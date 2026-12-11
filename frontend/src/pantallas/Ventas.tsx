import { useEffect, useState } from 'react'
import { anularVenta, getProductos, getVentas, mensajeDeError } from '../api'
import { CLAVES, guardar, leer } from '../almacenLocal'
import { guardarCatalogo, useCola } from '../cola'
import { diaVenezuela, usd } from '../formato'
import { reciboDeLocal, reciboDeVenta, type DatosRecibo } from '../recibo'
import { useRed } from '../red'
import type { Config, Producto, Venta } from '../tipos'
import { Recibo } from './Recibo'
import { useCadaRato } from '../vivo'

const hora = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/** Historial de ventas del día: ver recibo y anular (Issue #14). */
export function Ventas({ standId, standNombre, config }: { standId: string; standNombre: string; config: Config | null }) {
  const { enLinea } = useRed()
  const { cola } = useCola()
  // Última lista guardada: sin internet se sigue viendo el historial del día.
  const [ventas, setVentas] = useState<Venta[]>(() => {
    const g = leer<{ fecha: string; ventas: Venta[] } | null>(CLAVES.ventasDelDia(standId), null)
    return g?.fecha === diaVenezuela() ? g.ventas : []
  })
  const [error, setError] = useState<string | null>(null)
  const [recibo, setRecibo] = useState<DatosRecibo | null>(null)
  const [anulando, setAnulando] = useState<string | null>(null)
  const pendientes = cola.filter((v) => v.standId === standId)

  const cargar = () =>
    getVentas({ standId, fecha: diaVenezuela() })
      .then((vs) => {
        guardar(CLAVES.ventasDelDia(standId), { fecha: diaVenezuela(), ventas: vs })
        setVentas(vs)
        setError(null)
      })
      .catch((e) => setError(mensajeDeError(e)))

  useEffect(() => {
    if (enLinea) cargar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [standId, enLinea, cola.length])
  useCadaRato(cargar, 15_000) // las ventas de las otras cajas del stand

  async function anular(v: Venta) {
    const motivo = prompt(`¿Por qué anulas la venta #${reciboDeVenta(v, '').numero} de ${usd(v.totalUsd)}?\nEl stock se devuelve.`)
    if (motivo === null) return
    if (!motivo.trim()) return setError('Escribe el motivo para anular.')
    setAnulando(v.id)
    setError(null)
    try {
      await anularVenta(v.id, motivo.trim())
      guardarCatalogo(standId, await getProductos(standId)) // el stock volvió
      await cargar()
    } catch (e) {
      setError(mensajeDeError(e))
    } finally {
      setAnulando(null)
    }
  }

  const productos = leer<Producto[]>(CLAVES.productos(standId), [])
  const validas = ventas.filter((v) => !v.anulada)

  return (
    <div className="pantalla">
      <div className="encabezado">
        <span className="muted">
          {validas.length} {validas.length === 1 ? 'venta' : 'ventas'} · {usd(validas.reduce((s, v) => s + v.totalUsd, 0))}
        </span>
      </div>
      {!enLinea && <p className="aviso">Sin conexión: se muestran las guardadas en este dispositivo. Anular necesita internet.</p>}
      {error && <p className="error">{error}</p>}

      <div className="historial">
        {pendientes.map((v) => {
          const d = reciboDeLocal(v, productos, standNombre)
          return (
            <div key={v.id} className="tarjeta venta">
              <div className="venta__info">
                <strong>{hora(v.hechaEn)} · #{d.numero}</strong>
                <span className="muted pequeno">{d.lineas.map((l) => `${l.cantidad} ${l.nombre}`).join(', ')}</span>
              </div>
              <span className="etiqueta etiqueta--aviso">Por subir</span>
              <strong className="venta__total">{usd(d.totalUsd)}</strong>
              <div className="acciones">
                <button onClick={() => setRecibo(d)}>Recibo</button>
                <button disabled title="Primero tiene que subir">Anular</button>
              </div>
            </div>
          )
        })}

        {ventas.map((v) => (
          <div key={v.id} className={`tarjeta venta ${v.anulada ? 'venta--anulada' : ''}`}>
            <div className="venta__info">
              <strong>{hora(v.hechaEn)} · #{reciboDeVenta(v, '').numero}</strong>
              <span className="muted pequeno">{v.lineas.map((l) => `${l.cantidad} ${l.nombre}`).join(', ')}</span>
              {v.anulada && <span className="error pequeno">Anulada: {v.anulada.motivo}</span>}
            </div>
            <span>
              {v.sinConexion && <span className="etiqueta">sin internet</span>}{' '}
              {v.alertas.includes('PAGO_MOVIL_REPETIDO') && <span className="etiqueta etiqueta--aviso">ref. repetida</span>}
            </span>
            <strong className="venta__total">{usd(v.totalUsd)}</strong>
            <div className="acciones">
              <button onClick={() => setRecibo(reciboDeVenta(v, standNombre))}>Recibo</button>
              <button
                className="peligro"
                disabled={!enLinea || !!v.anulada || anulando === v.id}
                title={!enLinea ? 'Necesita internet' : undefined}
                onClick={() => anular(v)}
              >
                {anulando === v.id ? 'Anulando…' : v.anulada ? 'Anulada' : 'Anular'}
              </button>
            </div>
          </div>
        ))}
        {ventas.length === 0 && pendientes.length === 0 && <p className="muted">Todavía no hay ventas hoy.</p>}
      </div>

      {recibo && <Recibo datos={recibo} config={config} standId={standId} onCerrar={() => setRecibo(null)} />}
    </div>
  )
}
