import { useEffect, useRef, useState } from 'react'
import { cambiarEstadoPedido, getPedidos, mensajeDeError, revisarPagoPedido } from '../api'
import { CLAVES, guardar, leer } from '../almacenLocal'
import { usd } from '../formato'
import { enMoneda } from '../monedas'
import { useRed } from '../red'
import type { Pedido } from '../tipos'

const ABIERTOS: Pedido['estado'][] = ['pendiente', 'aceptado', 'listo']
const TEXTO: Record<Pedido['estado'], string> = {
  pendiente: 'Por cobrar',
  aceptado: 'Por cobrar',
  listo: 'Por cobrar',
  cobrado: 'Cobrado',
  cancelado: 'Cancelado',
}
const hora = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/** Pitido corto con Web Audio (sin archivos). Si el navegador no deja, no pasa nada. */
function pitar() {
  try {
    const ctx = new AudioContext()
    for (const [inicio, freq] of [[0, 880], [0.18, 1320]] as const) {
      const osc = ctx.createOscillator()
      const vol = ctx.createGain()
      osc.frequency.value = freq
      vol.gain.setValueAtTime(0.15, ctx.currentTime + inicio)
      vol.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + inicio + 0.16)
      osc.connect(vol).connect(ctx.destination)
      osc.start(ctx.currentTime + inicio)
      osc.stop(ctx.currentTime + inicio + 0.17)
    }
    setTimeout(() => ctx.close(), 600)
  } catch {
    // sin sonido
  }
}

/** Pedidos abiertos del stand: se refrescan cada 10 s y pitan cuando llega uno nuevo. */
export function usePedidos(standId: string) {
  const { enLinea } = useRed()
  const [pedidos, setPedidos] = useState<Pedido[]>(() => leer(CLAVES.pedidos(standId), []))
  const [nuevos, setNuevos] = useState(0)
  const vistos = useRef<Set<string> | null>(null)

  const cargar = async () => {
    try {
      const ps = await getPedidos(standId, ABIERTOS)
      guardar(CLAVES.pedidos(standId), ps)
      setPedidos(ps)
      const ids = new Set(ps.map((p) => p.id))
      // La primera carga no pita: solo los que llegan después.
      if (vistos.current) {
        const llegaron = ps.filter((p) => p.estado === 'pendiente' && !vistos.current!.has(p.id)).length
        if (llegaron > 0) {
          pitar()
          setNuevos((n) => n + llegaron)
        }
      }
      vistos.current = ids
    } catch {
      // sin conexión: seguimos mostrando los guardados
    }
  }

  useEffect(() => {
    if (!enLinea) return
    cargar()
    const id = setInterval(cargar, 10_000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [standId, enLinea])

  return { pedidos, nuevos, limpiarNuevos: () => setNuevos(0), recargar: cargar }
}

interface Props {
  pedidos: Pedido[]
  cobrandoId: string | null
  onCobrar: (p: Pedido) => void
  onCambio: () => void
}

/** Tarjetas de pedidos: en una feria el cliente pide y paga en el stand, así que solo Cobrar o Cancelar. */
export function PanelPedidos({ pedidos, cobrandoId, onCobrar, onCambio }: Props) {
  const { enLinea } = useRed()
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [exito, setExito] = useState<string | null>(null)

  async function cambiar(p: Pedido, estado: 'cancelado') {
    if (!confirm(`¿Cancelar el pedido ${p.numero} de ${p.cliente.nombre}?`)) return
    setOcupado(p.id)
    setError(null)
    try {
      await cambiarEstadoPedido(p.id, estado)
    } catch (e) {
      setError(mensajeDeError(e))
    } finally {
      setOcupado(null)
      onCambio()
    }
  }

  if (pedidos.length === 0) return <p className="muted">No hay pedidos abiertos. Llegan cuando un cliente pide desde el QR.</p>

  return (
    <div className="pedidos">
      {!enLinea && <p className="aviso">Sin conexión: los pedidos no se actualizan. Cobrar funciona igual; Cancelar necesita internet.</p>}
      {error && <p className="error">{error}</p>}
      {exito && <p className="exito">{exito}</p>}
      {pedidos.map((p) => (
        <article key={p.id} className={`tarjeta pedido pedido--${p.estado} ${cobrandoId === p.id ? 'pedido--cobrando' : ''}`}>
          <header className="pedido__cabecera">
            <strong className="pedido__numero">{p.numero}</strong>
            <span className="etiqueta">{TEXTO[p.estado]}</span>
            <span className="muted pequeno">{hora(p.creadoEn)}</span>
          </header>
          <div>
            <strong>{p.cliente.nombre}</strong>
            {p.cliente.telefono && (
              <a className="pequeno" href={`tel:${p.cliente.telefono}`}> · {p.cliente.telefono}</a>
            )}
          </div>
          <ul className="pedido__lineas">
            {p.lineas.map((l) => (
              <li key={l.productoId}>{l.cantidad} × {l.nombre}</li>
            ))}
          </ul>
          {p.nota && <p className="pedido__nota">Nota: {p.nota}</p>}
          {p.pagoReportado && (
            <PagoReportadoVista
              pedido={p}
              enLinea={enLinea}
              onRevisar={async (estado, motivo) => {
                setOcupado(p.id)
                setError(null)
                setExito(null)
                try {
                  const r = await revisarPagoPedido(p.id, estado, motivo)
                  if (estado === 'verificado')
                    setExito(
                      r.estado === 'cobrado'
                        ? `Pago de ${p.numero} verificado: el pedido quedó cobrado y bajó el stock.`
                        : `Pago de ${p.numero} verificado. Falta cobrar el resto en la caja.`,
                    )
                } catch (e) {
                  setError(mensajeDeError(e))
                } finally {
                  setOcupado(null)
                  onCambio()
                }
              }}
            />
          )}
          <div className="pedido__pie">
            <strong>{usd(p.totalUsd)}</strong>
            <div className="acciones">
              <button className="peligro" disabled={!enLinea || ocupado === p.id} onClick={() => cambiar(p, 'cancelado')}>Cancelar</button>
              <button className="primario" onClick={() => onCobrar(p)}>{cobrandoId === p.id ? 'En el carrito' : 'Cobrar'}</button>
            </div>
          </div>
        </article>
      ))}
    </div>
  )
}

const ESTADO_PAGO = { por_verificar: 'Por verificar', verificado: 'Verificado', rechazado: 'Rechazado' } as const

/** Pago móvil que el comprador reportó desde el QR: el stand lo mira en su banco y lo verifica o rechaza. */
function PagoReportadoVista({
  pedido,
  enLinea,
  onRevisar,
}: {
  pedido: Pedido
  enLinea: boolean
  onRevisar: (estado: 'verificado' | 'rechazado', motivo?: string) => void
}) {
  const r = pedido.pagoReportado!
  const [verCaptura, setVerCaptura] = useState(false)
  return (
    <div className={`pago-reportado pago-reportado--${r.estado}`}>
      <div className="pago-reportado__cabeza">
        <strong>{r.nombre} reportado</strong>
        <span className="etiqueta">{ESTADO_PAGO[r.estado]}</span>
      </div>
      <div className="pago-reportado__datos">
        <span>{enMoneda(r.monto, r.moneda)} <span className="muted pequeno">({usd(r.montoUsd)})</span></span>
        <span>Ref. <strong>{r.referencia}</strong>{r.banco && ` · ${r.banco}`}</span>
      </div>
      {r.faltaUsd > 0.009 && <p className="aviso pequeno">Faltan {usd(r.faltaUsd)} para cubrir el pedido.</p>}
      {r.motivo && <p className="muted pequeno">Motivo: {r.motivo}</p>}
      {r.captura && (
        <button className="pago-reportado__captura" onClick={() => setVerCaptura(true)} aria-label="Ver la captura del pago">
          <img src={r.captura} alt="Captura del pago" />
        </button>
      )}
      {r.estado === 'por_verificar' && (
        <div className="acciones">
          <button disabled={!enLinea} onClick={() => onRevisar('verificado')}>Verificar</button>
          <button
            className="peligro"
            disabled={!enLinea}
            onClick={() => {
              const motivo = prompt('¿Por qué lo rechazas? (p. ej. no aparece en el banco)')
              if (motivo !== null) onRevisar('rechazado', motivo.trim() || undefined)
            }}
          >
            Rechazar
          </button>
        </div>
      )}
      {verCaptura && r.captura && (
        <div className="ventana-fondo" onClick={() => setVerCaptura(false)}>
          <img className="pago-reportado__grande" src={r.captura} alt="Captura del pago" />
        </div>
      )}
    </div>
  )
}
