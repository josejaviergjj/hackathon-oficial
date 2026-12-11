// /pasaporte/:llave: la app del visitante. Su tarjeta, nivel, QR para la caja y premios.
import { useEffect, useState, type CSSProperties } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { CLAVE_LLAVE, getMiPasaporte, type PasaporteDelVisitante } from './api'
import { Tarjeta } from './Tarjeta'
import './pasaporte.css'
import { LogoStand } from './SelloIcono'

export default function MiPasaporte({ llave }: { llave: string }) {
  const [p, setP] = useState<PasaporteDelVisitante | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    localStorage.setItem(CLAVE_LLAVE, llave)
    document.title = 'Mi pasaporte'
    const cargar = () =>
      getMiPasaporte(llave)
        .then((x) => {
          setP(x)
          setError(null)
        })
        .catch((e) => setError(e instanceof Error ? e.message : 'Error desconocido'))
    cargar()
    // Refresca al volver a la pestaña (p. ej. después de pagar en un stand).
    const alVolver = () => document.visibilityState === 'visible' && cargar()
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [llave])

  if (!p) {
    return (
      <main className="pp-pagina">
        <h1>Mi pasaporte</h1>
        <p className={error ? 'pp-error' : 'pp-suave'}>{error ?? 'Cargando…'}</p>
      </main>
    )
  }

  const d = p.programa.diseno
  const disponibles = p.premios.filter((x) => !x.canjeadoEn)
  const usados = p.premios.filter((x) => x.canjeadoEn)
  const avance = Math.round((p.sellos / p.nivel.sellos) * 100)

  return (
    <main className="pp-pagina">
      <div>
        <p className="pp-suave">¡Hola, {p.cliente.nombre}!</p>
        <h1>{p.terminado ? '¡Completaste el pasaporte!' : `${p.nivel.nombre} · ${p.nivelIndice + 1} de ${p.totalNiveles}`}</h1>
      </div>

      <Tarjeta diseno={d} nivel={p.nivel} sellos={p.sellos}
        logos={p.standsSellados.map((s) => s.logo)}
        nombres={p.standsSellados.map((s) => s.nombre)}
        subtitulo={`${p.sellos} de ${p.nivel.sellos} sellos`} />

      <div className="pp-barra" aria-label="Niveles">
        {Array.from({ length: p.totalNiveles }, (_, i) => (
          <span key={i}
            className={i < p.nivelIndice || p.terminado ? 'pp-barra--hecho' : i === p.nivelIndice ? 'pp-barra--actual' : ''}
            style={i === p.nivelIndice ? ({ '--avance': `${avance}%` } as CSSProperties) : undefined} />
        ))}
      </div>
      {!p.terminado && (
        <p className="pp-suave">
          {p.nivel.sellos - p.sellos === 1 ? 'Te falta 1 sello' : `Te faltan ${p.nivel.sellos - p.sellos} sellos`} para «{p.nivel.recompensa.titulo}».
        </p>
      )}

      <section className="pp-caja pp-qr">
        <h2>Muéstralo al pagar</h2>
        <div className="pp-qr__codigo">
          <QRCodeSVG value={p.codigo} size={200} marginSize={1} />
        </div>
        <strong>{p.codigo}</strong>
        <span className="pp-suave">Al pagar, dile este código a la caja: te pone el sello del stand y ve tus premios.</span>
      </section>

      {disponibles.length > 0 && (
        <section>
          <h2>Tus premios</h2>
          <ul className="pp-premios">
            {disponibles.map((x) => (
              <li key={x.codigo} className="pp-premio">
                <strong>{x.titulo}</strong>
                <div className="pp-suave">{x.descripcion}</div>
                <span className="pp-premio__codigo">{x.codigo}</span>
                <span className="pp-suave">
                  {x.tipo === 'producto'
                    ? 'Pídelo en el stand que lo vende: dale tu código ' + p.codigo + ' o este código del premio.'
                    : 'Al pagar en cualquier stand, dale tu código ' + p.codigo + ' (o este) y la caja lo aplica.'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {usados.length > 0 && (
        <section>
          <h2>Premios usados</h2>
          <ul className="pp-premios">
            {usados.map((x) => (
              <li key={x.codigo} className="pp-premio pp-premio--usado">
                <strong>{x.titulo}</strong> · {x.codigo}
              </li>
            ))}
          </ul>
        </section>
      )}

      {p.standsSellados.length > 0 && (
        <section>
          <h2>Stands visitados en este nivel</h2>
          <div className="pp-stands">
            {p.standsSellados.map((s, i) => (
              <span key={`${s.standId}-${i}`} className="pp-stand"><LogoStand logo={s.logo} nombre={s.nombre} /> {s.nombre}</span>
            ))}
          </div>
        </section>
      )}

      <p className="pp-suave" style={{ fontSize: '0.8rem' }}>
        Consejo: «Agregar a pantalla de inicio» y la tendrás como una app. {d.condiciones}
      </p>
    </main>
  )
}
