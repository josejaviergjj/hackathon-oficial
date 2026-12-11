// Carrito del comprador en el catálogo del QR: arma el pedido y lo manda a la
// caja del stand (POST /publico/stands/:id/pedidos). Luego muestra el número
// del pedido y su estado, que se refresca solo.
import { useEffect, useState } from 'react'
import { crearPedido, getPedidoPublico, type DatoDePago, type EstadoPedido, type Moneda, type Pedido, type ProductoPublico } from './api'
import { ReportarPago } from './ReportarPago'
import { esPedidoPerdido, PedidoPerdido, type PagoBorrador } from './PedidoPerdido'
import { bs, usd } from './formato'

export type Cantidades = Record<string, number>

const TEXTO_ESTADO: Record<EstadoPedido, string> = {
  pendiente: 'Recibido. Paga aquí desde tu teléfono o en el stand con tu número.',
  aceptado: 'Aceptado: lo están preparando.',
  listo: '¡Listo! Acércate al stand a pagarlo y retirarlo.',
  cobrado: 'Pagado. ¡Buen provecho!',
  cancelado: 'El stand canceló este pedido. Pregunta en el stand.',
}

const claveGuardado = (standId: string) => `catalogo.pedido.${standId}`

/** Se guarda el pedido completo (productos y cliente) para poder reenviarlo si el servidor lo pierde. */
function leerGuardado(standId: string): { id: string; pedido: Pedido | null } | null {
  const crudo = localStorage.getItem(claveGuardado(standId))
  if (!crudo) return null
  try {
    const p = JSON.parse(crudo) as Pedido
    return p?.id ? { id: p.id, pedido: p } : null
  } catch {
    return { id: crudo, pedido: null } // formato viejo: solo el id
  }
}
const guardarPedido = (standId: string, p: Pedido) => localStorage.setItem(claveGuardado(standId), JSON.stringify(p))
const REFRESCO_MS = 5000

export function Carrito(props: {
  standId: string
  productos: ProductoPublico[]
  tasa: number
  monedas: Moneda[]
  cantidades: Cantidades
  setCantidades: (c: Cantidades) => void
  /** Número de WhatsApp del stand si acepta pedidos por ahí; si no, null. */
  whatsapp: string | null
  nombreStand: string
  /** Datos de cobro del stand para pagar desde el teléfono. */
  datosDePago?: DatoDePago[]
}) {
  const { standId, productos, tasa, monedas, cantidades, setCantidades, whatsapp, nombreStand, datosDePago } = props
  const [abierto, setAbierto] = useState(false)
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [nota, setNota] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pedido, setPedidoEstado] = useState<Pedido | null>(() => leerGuardado(standId)?.pedido ?? null)
  /** El servidor ya no tiene el pedido (se reinició): se ofrece reenviarlo. */
  const [perdido, setPerdido] = useState(false)
  /** Lo escrito en el pago, con el pedido al que pertenece: un pedido nuevo empieza en blanco. */
  const [borradorDe, setBorradorDe] = useState<{ pedidoId: string; datos: PagoBorrador } | null>(null)
  const setBorrador = (b: PagoBorrador | null, pedidoId = pedido?.id) =>
    setBorradorDe(b && pedidoId ? { pedidoId, datos: b } : null)
  const [reenviando, setReenviando] = useState(false)
  const [errorReenvio, setErrorReenvio] = useState<string | null>(null)
  const setPedido = (p: Pedido) => {
    guardarPedido(standId, p)
    setPedidoEstado(p)
  }
  const siSePerdio = (e: unknown) => {
    if (esPedidoPerdido(e)) setPerdido(true)
  }

  // Si el comprador recarga la página, sigue viendo su pedido.
  useEffect(() => {
    const g = leerGuardado(standId)
    if (!g) return
    getPedidoPublico(g.id)
      .then(setPedido)
      .catch((e) => {
        if (!esPedidoPerdido(e)) return // sin conexión: se sigue viendo el guardado
        if (g.pedido) setPerdido(true)
        else localStorage.removeItem(claveGuardado(standId)) // formato viejo: no hay con qué reenviarlo
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [standId])

  // Refresca el estado mientras el pedido siga abierto.
  const pedidoId = pedido?.id
  const cerrado = pedido?.estado === 'cobrado' || pedido?.estado === 'cancelado'
  useEffect(() => {
    if (!pedidoId || cerrado || perdido) return
    const t = setInterval(() => {
      getPedidoPublico(pedidoId).then(setPedido).catch(siSePerdio)
    }, REFRESCO_MS)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedidoId, cerrado, perdido])

  /** Vuelve a crear el pedido perdido con los mismos productos, nombre, teléfono y nota. */
  async function reenviar() {
    if (!pedido) return
    setReenviando(true)
    setErrorReenvio(null)
    try {
      const nuevo = await crearPedido(standId, {
        cliente: pedido.cliente,
        items: pedido.lineas.map((l) => ({ productoId: l.productoId, cantidad: l.cantidad })),
        nota: pedido.nota,
      })
      if (borradorDe) setBorradorDe({ ...borradorDe, pedidoId: nuevo.id }) // el pago escrito pasa al reenviado
      setPedido(nuevo)
      setPerdido(false)
    } catch (e) {
      setErrorReenvio(e instanceof Error ? e.message : 'No se pudo enviar el pedido.')
    } finally {
      setReenviando(false)
    }
  }

  const lineas = productos
    .filter((p) => cantidades[p.id] > 0)
    .map((p) => ({ producto: p, cantidad: cantidades[p.id] }))
  const unidades = lineas.reduce((s, l) => s + l.cantidad, 0)
  const totalUsd = lineas.reduce((s, l) => s + l.producto.precioUsd * l.cantidad, 0)

  const cambiar = (id: string, delta: number) => {
    const n = Math.max(0, (cantidades[id] ?? 0) + delta)
    const copia = { ...cantidades, [id]: n }
    if (n === 0) delete copia[id]
    setCantidades(copia)
  }

  const precio = (montoUsd: number) =>
    [monedas.includes('USD') ? usd(montoUsd) : null, monedas.includes('BS') ? bs(montoUsd * tasa) : null]
      .filter(Boolean)
      .join(' · ')

  async function enviar() {
    if (!nombre.trim()) {
      setError('Escribe tu nombre para que te llamen cuando esté listo.')
      return
    }
    setEnviando(true)
    setError(null)
    try {
      const nuevo = await crearPedido(standId, {
        cliente: { nombre: nombre.trim(), telefono: telefono.trim() || null },
        items: lineas.map((l) => ({ productoId: l.producto.id, cantidad: l.cantidad })),
        nota: nota.trim() || null,
      })
      setPedido(nuevo)
      setCantidades({})
      setAbierto(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar el pedido.')
    } finally {
      setEnviando(false)
    }
  }

  function pedirPorWhatsapp() {
    if (!whatsapp) return
    const texto = [
      `¡Hola ${nombreStand}! Quiero pedir:`,
      ...lineas.map((l) => `• ${l.cantidad} × ${l.producto.nombre} (${precio(l.producto.precioUsd * l.cantidad)})`),
      `Total: ${precio(totalUsd)}`,
      nombre.trim() ? `A nombre de: ${nombre.trim()}` : '',
      nota.trim() ? `Nota: ${nota.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n')
    window.open(`https://wa.me/${whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener')
  }

  function nuevoPedido() {
    localStorage.removeItem(claveGuardado(standId))
    setPedidoEstado(null)
    setPerdido(false)
    setBorrador(null)
  }

  return (
    <>
      {pedido && (
        <div className={`cw-pedido cw-pedido--${pedido.estado}`} role="status">
          <span className="cw-pedido__numero">Pedido {pedido.numero}</span>
          {perdido ? (
            <PedidoPerdido enviando={reenviando} error={errorReenvio} onReenviar={reenviar} onDescartar={nuevoPedido} />
          ) : (
            <>
              <span>{TEXTO_ESTADO[pedido.estado]}</span>
              <span className="cw-pedido__total">{precio(pedido.totalUsd)}</span>
              <ReportarPago
                key={pedido.id}
                pedido={pedido}
                standId={standId}
                datos={datosDePago}
                onActualizado={setPedido}
                borrador={borradorDe?.pedidoId === pedido.id ? borradorDe.datos : null}
                onBorrador={(b) => setBorrador(b.referencia.trim() ? b : null)}
                onPerdido={(b) => {
                  setBorrador(b)
                  setPerdido(true)
                }}
              />
            </>
          )}
          {cerrado && !perdido && (
            <button type="button" className="cw-boton cw-boton--suave" onClick={nuevoPedido}>
              Hacer otro pedido
            </button>
          )}
        </div>
      )}

      {unidades > 0 && !abierto && (
        <button type="button" className="cw-barra" onClick={() => setAbierto(true)}>
          <span>Ver mi pedido ({unidades})</span>
          <strong>{precio(totalUsd)}</strong>
        </button>
      )}

      {abierto && (
        <div className="cw-panel__fondo" onClick={() => setAbierto(false)}>
          <section className="cw-panel" role="dialog" aria-modal="true" aria-label="Mi pedido"
            onClick={(e) => e.stopPropagation()}>
            <h2 className="cw__seccion">Mi pedido</h2>

            {lineas.length === 0 && <p>Tu pedido está vacío.</p>}
            <ul className="cw-panel__lineas">
              {lineas.map(({ producto, cantidad }) => (
                <li key={producto.id}>
                  <span>{producto.nombre}</span>
                  <span className="cw-cantidad">
                    <button type="button" onClick={() => cambiar(producto.id, -1)} aria-label="Quitar uno">−</button>
                    <span>{cantidad}</span>
                    <button type="button" onClick={() => cambiar(producto.id, 1)} aria-label="Añadir uno">+</button>
                  </span>
                  <span>{precio(producto.precioUsd * cantidad)}</span>
                </li>
              ))}
            </ul>
            <p className="cw-panel__total">Total: <strong>{precio(totalUsd)}</strong></p>

            <label className="cw-campo">Tu nombre
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} autoComplete="given-name" />
            </label>
            <label className="cw-campo">Teléfono (opcional)
              <input value={telefono} onChange={(e) => setTelefono(e.target.value)} inputMode="tel" maxLength={20} />
            </label>
            <label className="cw-campo">Nota para el stand (opcional)
              <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={200} placeholder="p. ej. sin cebolla" />
            </label>

            {error && <p className="cw__aviso--error">{error}</p>}

            {!!datosDePago?.length && (
              <div className="cw-formas">
                <span>Puedes pagar con</span>
                <ul>
                  {datosDePago.map((d) => (
                    <li key={d.metodo} title={d.ayuda ?? d.nombre}>
                      <IconoPago dato={d} />
                      {d.nombre}
                    </li>
                  ))}
                  <li title="Efectivo o tarjeta al retirar">
                    <IconoPago />
                    En el stand
                  </li>
                </ul>
              </div>
            )}
            <div className="cw-panel__acciones">
              <button type="button" className="cw-boton cw-boton--suave" onClick={() => setAbierto(false)}>
                Seguir viendo
              </button>
              {whatsapp && (
                <button type="button" className="cw-boton cw-boton--whatsapp" disabled={lineas.length === 0}
                  onClick={pedirPorWhatsapp}>
                  Pedir por WhatsApp
                </button>
              )}
              <button type="button" className="cw-boton" disabled={enviando || lineas.length === 0} onClick={enviar}>
                {enviando ? 'Enviando…' : 'Pedir al stand'}
              </button>
            </div>
            <p className="cw-panel__nota">
              Pide y paga desde tu teléfono (pago móvil, transferencia, Zelle…) o en el stand al retirar.
            </p>
          </section>
        </div>
      )}
    </>
  )
}

/** Ícono de una forma de pago: teléfono (pago móvil), billete ($ / Zelle…), banco (transferencia) o tienda (en el stand). */
function IconoPago({ dato }: { dato?: DatoDePago }) {
  const texto = dato ? `${dato.metodo} ${dato.nombre}`.toLowerCase() : ''
  const tipo = !dato
    ? 'stand'
    : /m[oó]vil|telefono/.test(texto)
      ? 'movil'
      : /zelle|paypal|binance|usdt|cripto/.test(texto) || dato.moneda !== 'BS'
        ? 'divisa'
        : 'banco'
  const trazos: Record<string, React.ReactNode> = {
    movil: <path d="M8 3h8v18H8zM11 18h2" />,
    divisa: <path d="M12 3v18M16 7.5c-.8-1.2-2.2-1.8-4-1.8-2.3 0-3.8 1.1-3.8 2.8 0 4 7.8 2.2 7.8 6.4 0 1.8-1.6 3-4 3-1.9 0-3.4-.7-4.2-2" />,
    banco: <path d="M3 9l9-5 9 5M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18" />,
    stand: <path d="M4 10h16l-1.5-5h-13zM5 10v10h14V10M10 20v-5h4v5" />,
  }
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {trazos[tipo]}
    </svg>
  )
}
