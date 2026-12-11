// Gráfico de barras horizontales de una sola serie (un color), con el valor en la punta,
// tooltip al pasar el mouse y una vista de tabla para quien prefiera leer los números.
import { useState, type CSSProperties, type ReactNode } from 'react'

export interface FilaBarra {
  id: string
  nombre: string
  /** Lo que mide la barra (en una sola unidad, p. ej. $). */
  valor: number
  /** Texto en la punta de la barra (un solo número). */
  etiqueta: string
  /** Lo que se agrega en el tooltip y en la tabla. */
  detalle?: string
  /** Una línea debajo de la fila (p. ej. los 3 más vendidos del stand). */
  nota?: string
  onClick?: () => void
}

export function Barras({
  titulo,
  subtitulo,
  filas,
  vacio,
  columnas,
  accion,
}: {
  titulo: string
  subtitulo?: string
  filas: FilaBarra[]
  vacio: string
  /** Encabezados de la tabla: [nombre, valor, detalle]. */
  columnas: [string, string, string?]
  accion?: ReactNode
}) {
  const [tabla, setTabla] = useState(false)
  const [encima, setEncima] = useState<string | null>(null)
  const ordenadas = [...filas].sort((a, b) => b.valor - a.valor)
  const max = Math.max(...ordenadas.map((f) => f.valor), 0)

  return (
    <section className="tarjeta barras">
      <div className="barras__cabeza">
        <div>
          <h3>{titulo}</h3>
          {subtitulo && <p className="muted pequeno">{subtitulo}</p>}
        </div>
        <div className="barras__acciones">
          {accion}
          {ordenadas.length > 0 && (
            <div className="segmentado" role="group" aria-label="Cómo verlo">
              <button className={!tabla ? 'activo' : ''} aria-pressed={!tabla} onClick={() => setTabla(false)}>Gráfico</button>
              <button className={tabla ? 'activo' : ''} aria-pressed={tabla} onClick={() => setTabla(true)}>Tabla</button>
            </div>
          )}
        </div>
      </div>

      {ordenadas.length === 0 ? (
        <p className="muted">{vacio}</p>
      ) : tabla ? (
        <table className="tabla">
          <thead>
            <tr>
              <th>{columnas[0]}</th>
              {columnas[2] && <th className="num">{columnas[2]}</th>}
              <th className="num">{columnas[1]}</th>
              {ordenadas.some((f) => f.onClick) && <th></th>}
            </tr>
          </thead>
          <tbody>
            {ordenadas.map((f) => (
              <tr key={f.id}>
                <td>
                  {f.nombre}
                  {f.nota && <div className="muted pequeno">{f.nota}</div>}
                </td>
                {columnas[2] && <td className="num">{f.detalle}</td>}
                <td className="num">{f.etiqueta}</td>
                {ordenadas.some((x) => x.onClick) && (
                  <td className="num">{f.onClick && <button onClick={f.onClick}>Ver</button>}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <ol className="barras__lista">
          {ordenadas.map((f, i) => {
            const pct = max > 0 ? (f.valor / max) * 100 : 0
            const contenido = (
              <>
                <span className="barras__nombre">
                  <span className="barras__puesto">{i + 1}</span>
                  {f.nombre}
                </span>
                <span className="barras__pista">
                  <span className="barras__barra" style={{ '--p': Math.max(pct, f.valor > 0 ? 1.5 : 0), animationDelay: `${i * 60}ms` } as CSSProperties} />
                  <span className="barras__valor">{f.etiqueta}</span>
                </span>
                {f.nota && <span className="barras__nota">{f.nota}</span>}
                {encima === f.id && (
                  <span className="barras__tooltip" role="tooltip">
                    <strong>{f.nombre}</strong>
                    <span>{f.etiqueta}</span>
                    {f.detalle && <span className="muted">{f.detalle}</span>}
                    {f.onClick && <span className="muted">Clic para ver el detalle</span>}
                  </span>
                )}
              </>
            )
            const comunes = {
              className: `barras__fila ${f.onClick ? 'barras__fila--accion' : ''}`,
              onMouseEnter: () => setEncima(f.id),
              onMouseLeave: () => setEncima(null),
              onFocus: () => setEncima(f.id),
              onBlur: () => setEncima(null),
            }
            return (
              <li key={f.id}>
                {f.onClick ? (
                  <button type="button" {...comunes} onClick={f.onClick} aria-label={`${f.nombre}: ${f.etiqueta}${f.detalle ? `, ${f.detalle}` : ''}. Ver detalle`}>
                    {contenido}
                  </button>
                ) : (
                  <div {...comunes} tabIndex={0} aria-label={`${f.nombre}: ${f.etiqueta}${f.detalle ? `, ${f.detalle}` : ''}`}>
                    {contenido}
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
