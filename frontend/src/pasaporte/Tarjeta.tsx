// Tarjeta de sellos del pasaporte, pintada con programa.diseno.
// La usan la app del visitante y la vista previa del editor del organizador.
import type { CSSProperties } from 'react'
import type { DisenoPasaporte, Nivel } from './api'

const ICONOS: Record<string, string> = {
  check: '✔', x: '✖', estrella: '★', corazon: '♥', taza: '☕', circulo: '●',
  diamante: '◆', rayo: '⚡', regalo: '🎁',
}

// Ángulos fijos por casilla (siempre los mismos, como sellos de tinta).
const ANGULOS = [-12, 8, -5, 14, -9, 4, -15, 10, -3, 12]

const TAMANOS = { pequena: '2.6rem', mediana: '3.4rem', grande: '4.4rem' }
const RADIOS = { circulo: '50%', cuadrado: '4px', redondeado: '28%' }

export function Tarjeta(props: {
  diseno: DisenoPasaporte
  nivel: Nivel
  /** Sellos puestos en este nivel. */
  sellos: number
  /** Logo de cada sello puesto (para icono "logo"). */
  logos?: (string | null)[]
  titulo?: string
  subtitulo?: string
}) {
  const { diseno: d, nivel, sellos, logos = [] } = props
  const colorSello = nivel.color ?? d.colorSello
  const premios = new Set(nivel.enElCamino.map((e) => e.sello))
  premios.add(nivel.sellos)

  const estilo = {
    '--pp-fondo': d.colorFondo,
    '--pp-fondo2': d.colorFondo2,
    '--pp-texto': d.colorTexto,
    '--pp-sello': colorSello,
    '--pp-figura': TAMANOS[d.tamanoFigura] ?? TAMANOS.mediana,
    '--pp-radio': RADIOS[d.forma] ?? RADIOS.circulo,
  } as CSSProperties

  return (
    <div className={`pp-tarjeta pp-tarjeta--${d.estilo}`} style={estilo}>
      <div className="pp-tarjeta__cabecera">
        <strong>{props.titulo ?? d.titulo}</strong>
        {props.subtitulo && <span>{props.subtitulo}</span>}
      </div>

      <div className="pp-casillas">
        {Array.from({ length: nivel.sellos }, (_, i) => {
          const n = i + 1
          const puesto = n <= sellos
          const conPremio = d.marcarPremios && premios.has(n)
          const angulo = d.inclinar && puesto ? ANGULOS[i % ANGULOS.length] : 0
          let contenido: string
          if (puesto) {
            contenido =
              d.icono === 'logo' ? (logos[i] ?? '★') : d.icono === 'numero' ? String(n) : (ICONOS[d.icono] ?? '★')
          } else {
            contenido = d.selloVacio === 'numero' ? String(n) : ''
          }
          return (
            <span key={n}
              className={`pp-casilla pp-casilla--${puesto ? 'puesta' : `vacia pp-casilla--${d.selloVacio}`}`}
              style={{ transform: `rotate(${angulo}deg)` }}
              title={puesto ? `Sello ${n}` : `Casilla ${n}`}>
              {contenido}
              {conPremio && <span className="pp-casilla__premio" aria-label="Premio">🎁</span>}
            </span>
          )
        })}
      </div>

      {d.mensaje && <p className="pp-tarjeta__mensaje">{d.mensaje}</p>}
    </div>
  )
}
