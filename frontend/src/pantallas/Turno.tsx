import { useEffect, useState, type FormEvent } from 'react'
import { abrirCaja, cerrarCaja, getCaja, mensajeDeError } from '../api'
import { aNumero, bs, r2, usd } from '../formato'
import { useRed } from '../red'
import type { EstadoCaja, Moneda, PorMoneda, SesionCaja } from '../tipos'

const enMoneda = (n: number, m: Moneda) => (m === 'USD' ? usd(n) : bs(n))
const hora = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
const aMontos = (m: { USD: string; BS: string }): PorMoneda => ({ USD: r2(aNumero(m.USD)), BS: r2(aNumero(m.BS)) })

/** Diferencia en verde si cuadra (± 0,01), roja si falta, naranja si sobra. */
function Diferencia({ d, moneda }: { d: number; moneda: Moneda }) {
  const cuadra = Math.abs(d) < 0.01
  return (
    <strong className={cuadra ? 'exito' : d < 0 ? 'error' : 'aviso'}>
      {cuadra ? '✔ Cuadra' : d < 0 ? `Falta ${enMoneda(-d, moneda)}` : `Sobra ${enMoneda(d, moneda)}`}
    </strong>
  )
}

function ResumenCerrada({ s }: { s: SesionCaja }) {
  return (
    <div className="tarjeta turno-cerrado">
      <div className="muted pequeno">
        {hora(s.abiertaEn)} – {s.cerradaEn && hora(s.cerradaEn)} · {s.cantidadVentas} {s.cantidadVentas === 1 ? 'venta' : 'ventas'}
        {s.nota && <> · «{s.nota}»</>}
      </div>
      <table className="tabla">
        <thead><tr><th></th><th className="num">Esperado</th><th className="num">Contado</th><th className="num">Diferencia</th></tr></thead>
        <tbody>
          {(['USD', 'BS'] as const).map((m) => (
            <tr key={m}>
              <td>{m === 'USD' ? 'Dólares' : 'Bolívares'}</td>
              <td className="num">{enMoneda(s.esperado[m], m)}</td>
              <td className="num">{s.contado ? enMoneda(s.contado[m], m) : '—'}</td>
              <td className="num">{s.diferencia ? <Diferencia d={s.diferencia[m]} moneda={m} /> : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Abrir caja con fondo y cerrarla contando el efectivo (Issue #14). */
export function Turno({ standId }: { standId: string }) {
  const { enLinea } = useRed()
  const [estado, setEstado] = useState<EstadoCaja | null>(null)
  const [fondo, setFondo] = useState({ USD: '', BS: '' })
  const [contado, setContado] = useState({ USD: '', BS: '' })
  const [nota, setNota] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const cargar = () =>
    getCaja(standId)
      .then((e) => {
        setEstado(e)
        setError(null)
      })
      .catch((e) => setError(mensajeDeError(e)))

  // Con la caja abierta, el esperado cambia con cada venta: refrescamos.
  useEffect(() => {
    if (!enLinea) return
    cargar()
    const id = setInterval(cargar, 15_000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [standId, enLinea])

  async function hacer(accion: () => Promise<unknown>) {
    setOcupado(true)
    setError(null)
    try {
      await accion()
      await cargar()
    } catch (e) {
      setError(mensajeDeError(e))
    } finally {
      setOcupado(false)
    }
  }

  function abrir(e: FormEvent) {
    e.preventDefault()
    hacer(() => abrirCaja(standId, aMontos(fondo)).then(() => setFondo({ USD: '', BS: '' })))
  }

  function cerrar(e: FormEvent) {
    e.preventDefault()
    if (!contado.USD.trim() && !contado.BS.trim()) return setError('Escribe lo que contaste en la caja.')
    hacer(() =>
      cerrarCaja(standId, aMontos(contado), nota.trim() || null).then(() => {
        setContado({ USD: '', BS: '' })
        setNota('')
      }),
    )
  }

  const abierta = estado?.abierta
  const deshabilitado = !enLinea || ocupado

  return (
    <div className="pantalla angosta">
      <h2>Abrir y cerrar caja</h2>
      {!enLinea && <p className="aviso">Necesita internet. Mientras tanto puedes seguir vendiendo: vender no exige caja abierta.</p>}
      {error && <p className="error">{error}</p>}

      {estado && !abierta && (
        <form className="tarjeta turno" onSubmit={abrir}>
          <h3>🔓 Abrir caja</h3>
          <p className="muted pequeno">¿Con cuánto efectivo empiezas para dar vuelto?</p>
          <div className="dos">
            <label>Fondo en $<input inputMode="decimal" placeholder="0,00" value={fondo.USD} onChange={(e) => setFondo({ ...fondo, USD: e.target.value })} /></label>
            <label>Fondo en Bs<input inputMode="decimal" placeholder="0,00" value={fondo.BS} onChange={(e) => setFondo({ ...fondo, BS: e.target.value })} /></label>
          </div>
          <button className="primario grande" disabled={deshabilitado}>{enLinea ? 'Abrir caja' : 'Necesita internet'}</button>
        </form>
      )}

      {abierta && (
        <>
          <div className="tarjeta turno">
            <h3>🟢 Caja abierta desde las {hora(abierta.abiertaEn)}</h3>
            <div className="cifras">
              <div className="cifra"><span className="muted pequeno">Fondo</span><strong>{usd(abierta.fondo.USD)}</strong><span>{bs(abierta.fondo.BS)}</span></div>
              <div className="cifra"><span className="muted pequeno">Debería haber</span><strong>{usd(abierta.esperado.USD)}</strong><span>{bs(abierta.esperado.BS)}</span></div>
              <div className="cifra"><span className="muted pequeno">Ventas</span><strong>{abierta.cantidadVentas}</strong></div>
            </div>
            <p className="muted pequeno">Debería haber = fondo + efectivo cobrado − vuelto entregado. El pago móvil no entra en la caja.</p>
          </div>

          <form className="tarjeta turno" onSubmit={cerrar}>
            <h3>🔒 Cerrar caja</h3>
            <p className="muted pequeno">Cuenta el efectivo y escribe cuánto hay.</p>
            <div className="dos">
              <label>Contado en $<input inputMode="decimal" placeholder={String(abierta.esperado.USD)} value={contado.USD} onChange={(e) => setContado({ ...contado, USD: e.target.value })} /></label>
              <label>Contado en Bs<input inputMode="decimal" placeholder={String(abierta.esperado.BS)} value={contado.BS} onChange={(e) => setContado({ ...contado, BS: e.target.value })} /></label>
            </div>
            {(contado.USD.trim() || contado.BS.trim()) && (
              <div className="resumen">
                {(['USD', 'BS'] as const).map((m) => (
                  <span key={m} style={{ display: 'contents' }}>
                    <span>{m === 'USD' ? 'Dólares' : 'Bolívares'}</span>
                    <Diferencia d={r2(aMontos(contado)[m] - abierta.esperado[m])} moneda={m} />
                  </span>
                ))}
              </div>
            )}
            <label>Nota (opcional)<input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej. pagué el hielo con la caja" /></label>
            <button className="primario grande" disabled={deshabilitado}>{enLinea ? 'Cerrar caja' : 'Necesita internet'}</button>
          </form>
        </>
      )}

      {estado && estado.cerradas.length > 0 && (
        <section className="pantalla">
          <h3>Cierres de hoy</h3>
          {estado.cerradas.map((s) => <ResumenCerrada key={s.id} s={s} />)}
        </section>
      )}
    </div>
  )
}
