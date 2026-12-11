// Página pública /c/:standId: lo que ve el comprador al escanear el QR.
// No pide login. Precios en $ y en Bs con la tasa del día.
import { useEffect, useState } from 'react'
import { getCatalogo, type CatalogoPublico as Catalogo } from './api'
import './catalogo.css'

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'ok'; catalogo: Catalogo }
  | { tipo: 'error'; mensaje: string }

const usd = (n: number) => `$ ${n.toFixed(2)}`
const bs = (n: number) =>
  `Bs ${n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export default function CatalogoPublico({ standId }: { standId: string }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' })

  useEffect(() => {
    const control = new AbortController()
    getCatalogo(standId, control.signal)
      .then((catalogo) => setEstado({ tipo: 'ok', catalogo }))
      .catch((err) => {
        if (control.signal.aborted) return
        setEstado({
          tipo: 'error',
          mensaje:
            err instanceof TypeError
              ? 'No hay conexión con el servidor. Intenta de nuevo en un momento.'
              : err instanceof Error
                ? err.message
                : 'Error desconocido',
        })
      })
    return () => control.abort()
  }, [standId])

  if (estado.tipo === 'cargando') {
    return <main className="catalogo"><p className="catalogo__aviso">Cargando catálogo…</p></main>
  }
  if (estado.tipo === 'error') {
    return (
      <main className="catalogo">
        <h1>Catálogo</h1>
        <p className="catalogo__aviso catalogo__aviso--error">{estado.mensaje}</p>
      </main>
    )
  }

  const { stand, tasa, productos } = estado.catalogo
  return (
    <main className="catalogo">
      <header className="catalogo__cabecera">
        <h1>{stand.nombre}</h1>
        <p className="catalogo__tasa">Tasa del día: {bs(tasa)} por $1</p>
      </header>

      {productos.length === 0 ? (
        <p className="catalogo__aviso">Este stand todavía no tiene productos.</p>
      ) : (
        <ul className="catalogo__lista">
          {productos.map((p) => (
            <li
              key={p.id}
              className={`producto${p.disponible ? '' : ' producto--agotado'}`}
            >
              <span className="producto__emoji" aria-hidden="true">{p.emoji}</span>
              <span className="producto__nombre">{p.nombre}</span>
              <span className="producto__precio">
                <strong>{usd(p.precioUsd)}</strong>
                <small>{bs(p.precioBs)}</small>
              </span>
              {!p.disponible && <span className="producto__etiqueta">Agotado</span>}
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
