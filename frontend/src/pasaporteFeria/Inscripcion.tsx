// /pasaporte: lo que ve el visitante al escanear el QR de la entrada.
// Explica cómo funciona, muestra niveles, premios y stands, y lo inscribe.
import { useEffect, useState, type FormEvent } from 'react'
import {
  CLAVE_LLAVE,
  ErrorPasaporte,
  getPasaportePublico,
  unirse,
  type ProgramaPublico,
  type StandPasaporte,
} from './api'
import { Tarjeta } from './Tarjeta'
import './pasaporte.css'
import { LogoStand } from './SelloIcono'

const irAMiPasaporte = (llave: string) => {
  localStorage.setItem(CLAVE_LLAVE, llave)
  window.location.assign(`/pasaporte/${encodeURIComponent(llave)}`)
}

export default function Inscripcion() {
  const [datos, setDatos] = useState<{ programa: ProgramaPublico; stands: StandPasaporte[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [enviando, setEnviando] = useState(false)
  const llaveGuardada = localStorage.getItem(CLAVE_LLAVE)

  useEffect(() => {
    document.title = 'Pasaporte de la feria'
    getPasaportePublico()
      .then(setDatos)
      .catch((e) =>
        setError(
          e instanceof ErrorPasaporte && e.codigo === 'FIDELIDAD_INACTIVA'
            ? 'El pasaporte de la feria todavía no está activo. ¡Vuelve más tarde!'
            : e instanceof Error ? e.message : 'Error desconocido',
        ),
      )
  }, [])

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (!nombre.trim() || !telefono.trim()) {
      setError('Escribe tu nombre y tu teléfono.')
      return
    }
    setEnviando(true)
    setError(null)
    try {
      const p = await unirse(nombre.trim(), telefono.trim())
      if (!p.llave) throw new Error('El servidor no devolvió tu pasaporte.')
      irAMiPasaporte(p.llave)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear tu pasaporte.')
      setEnviando(false)
    }
  }

  if (!datos) {
    return (
      <main className="pp-pagina">
        <h1>Pasaporte de la feria</h1>
        <p className={error ? 'pp-error' : 'pp-suave'}>{error ?? 'Cargando…'}</p>
      </main>
    )
  }

  const { programa, stands } = datos
  const d = programa.diseno
  const primero = programa.niveles[0]

  return (
    <main className="pp-pagina">
      <div>
        <h1>{d.titulo || programa.nombre}</h1>
        <p className="pp-suave">{d.mensaje}</p>
      </div>

      {llaveGuardada && (
        <button type="button" className="pp-boton" onClick={() => irAMiPasaporte(llaveGuardada)}>
          Ver mi pasaporte →
        </button>
      )}

      {primero && <Tarjeta diseno={d} nivel={primero} sellos={0} subtitulo={primero.nombre} />}

      <section className="pp-caja">
        <h2>Cómo funciona</h2>
        <ol className="pp-suave" style={{ paddingLeft: '1.2rem', margin: 0 }}>
          <li>Te inscribes aquí y el pasaporte queda en tu teléfono.</li>
          <li>
            Al pagar, muestras tu QR en la caja:{' '}
            {programa.reglas.sellosPor === 'stand'
              ? 'cada stand distinto te pone su sello'
              : 'cada compra te da un sello'}
            {programa.reglas.compraMinima > 0 && ` (compras desde ${programa.reglas.compraMinima} $)`}.
          </li>
          <li>Llenas el nivel, ganas el premio y pasas al siguiente.</li>
        </ol>
      </section>

      <section className="pp-caja">
        <h2>Niveles y premios</h2>
        <ul className="pp-niveles">
          {programa.niveles.map((n) => (
            <li key={n.id}>
              <span className="pp-niveles__punto" style={{ background: n.color ?? d.colorSello }} />
              <div>
                <strong>{n.nombre}</strong> · {n.sellos} sellos → {n.recompensa.titulo}
                {n.enElCamino.map((e) => (
                  <div key={e.sello} className="pp-suave">Premio en el sello {e.sello}: {e.recompensa.titulo}</div>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {stands.length > 0 && (
        <section>
          <h2>Stands participantes</h2>
          <div className="pp-stands">
            {stands.map((s) => (
              <span key={s.id} className="pp-stand"><LogoStand logo={s.logo} nombre={s.nombre} /> {s.nombre}</span>
            ))}
          </div>
        </section>
      )}

      <form className="pp-caja pp-form" onSubmit={enviar}>
        <h2>Consigue tu pasaporte</h2>
        <label>Nombre
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} autoComplete="given-name" />
        </label>
        <label>Teléfono
          <input value={telefono} onChange={(e) => setTelefono(e.target.value)} inputMode="tel" maxLength={20}
            placeholder="04141234567" autoComplete="tel" />
        </label>
        {error && <p className="pp-error">{error}</p>}
        <button type="submit" className="pp-boton" disabled={enviando}>
          {enviando ? 'Creando…' : 'Quiero mi pasaporte'}
        </button>
        {d.condiciones && <p className="pp-suave" style={{ fontSize: '0.8rem' }}>{d.condiciones}</p>}
      </form>
    </main>
  )
}
