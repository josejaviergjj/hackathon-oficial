// Carrito del comprador en el catálogo del QR: arma el pedido y lo manda a la
// caja del stand (POST /publico/stands/:id/pedidos). Luego muestra el número
// del pedido y su estado, que se refresca solo.
import { useEffect, useState } from 'react'
import { crearPedido, getPedidoPublico, type DatoDePago, type EstadoPedido, type Moneda, type Pedido, type ProductoPublico } from './api'
import { ReportarPago } from './ReportarPago'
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
  const [pedido, setPedido] = useState<Pedido | null>(null)

  // Si el comprador recarga la página, sigue viendo su pedido.
  useEffect(() => {
    const id = localStorage.getItem(claveGuardado(standId))
    if (id) getPedidoPublico(id).then(setPedido).catch(() => localStorage.removeItem(claveGuardado(standId)))
  }, [standId])

  // Refresca el estado mientras el pedido siga abierto.
  const pedidoId = pedido?.id
  const cerrado = pedido?.estado === 'cobrado' || pedido?.estado === 'cancelado'
  useEffect(() => {
    if (!pedidoId || cerrado) return
    const t = setInterval(() => {
      getPedidoPublico(pedidoId).then(setPedido).catch(() => {})
    }, REFRESCO_MS)
    return () => clearInterval(t)
  }, [pedidoId, cerrado])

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
      localStorage.setItem(claveGuardado(standId), nuevo.id)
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
    setPedido(null)
  }

  return (
    <>
      {pedido && (
        <div className={`cw-pedido cw-pedido--${pedido.estado}`} role="status">
          <span className="cw-pedido__numero">Pedido {pedido.numero}</span>
          <span>{TEXTO_ESTADO[pedido.estado]}</span>
          <span className="cw-pedido__total">{precio(pedido.totalUsd)}</span>
          <ReportarPago pedido={pedido} standId={standId} datos={datosDePago} onActualizado={setPedido} />
          {cerrado && (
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
            <p className="cw-panel__nota">Pagas en el stand al retirar. El precio final es el de la caja.</p>
          </section>
        </div>
      )}
    </>
  )
}
