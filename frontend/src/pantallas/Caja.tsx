import { useEffect, useMemo, useRef, useState, useCallback, type CSSProperties } from 'react'
import { ApiError, getListas, getPedidos, getProductos, getVentas, mensajeDeError } from '../api'
import { useCadaRato } from '../vivo'
import { CLAVES, guardar, leer } from '../almacenLocal'
import { mensajeErrorVenta } from '../cobro'
import { guardarCatalogo, useCola, vender } from '../cola'
import { useRed } from '../red'
import { ahoraVenezuela, bs, r2, STOCK_MINIMO, usd } from '../formato'
import { LISTA_BASE, precioDe, totalUsd } from '../precios'
import { descuentoDe } from '../descuentoPremio'
import type { Config, ItemVenta, ListaPrecios, Pago, ParteVuelto, Pedido, PremioConsultado, Producto, Tasa } from '../tipos'
import { BotonVerQR } from '../catalogo'
import { reciboDeLocal, reciboDeVenta, type DatosRecibo } from '../recibo'
import { Cobro } from './Cobro'
import { PasaporteCaja, type TarjetaVenta } from './PasaporteCaja'
import { DetallePedido, TiraPedidos, usePedidos } from './Pedidos'
import { Recibo } from './Recibo'
import { Icono } from '../iconos'
import { Monograma, tono } from '../monograma'
import { tasasDeLaVenta } from '../monedas'
import { Celebracion } from './Celebracion'

interface Props {
  standId: string
  standNombre: string
  tasa: Tasa | null
  config: Config | null
}

export function Caja({ standId, standNombre, tasa, config }: Props) {
  const [productos, setProductos] = useState<Producto[]>(() => leer(CLAVES.productos(standId), []))
  const [listas, setListas] = useState<ListaPrecios[]>(() => leer(CLAVES.listas(standId), [LISTA_BASE]))
  const [listaId, setListaId] = useState('base')
  const [carrito, setCarrito] = useState<Record<string, number>>({})
  /** id de la venta: se crea al pulsar Cobrar y se reusa si hay que reintentar. */
  const [ventaId, setVentaId] = useState<string | null>(null)
  const [aviso, setAviso] = useState<{ tipo: 'exito' | 'aviso' | 'error'; texto: string } | null>(null)
  const [recibo, setRecibo] = useState<DatosRecibo | null>(null)
  const [fiesta, setFiesta] = useState<{ total: string; sinInternet: boolean } | null>(null)
  const terminarFiesta = useCallback(() => setFiesta(null), [])
  /** Pedido del QR que se está cobrando (la venta lleva su pedidoId). */
  const [pedido, setPedido] = useState<Pedido | null>(null)
  /** Pedido abierto en la columna derecha (en vez del carrito). */
  const [abiertoId, setAbiertoId] = useState<string | null>(null)
  /** Pasaporte de la feria: sello y premio de esta venta. */
  const [tarjeta, setTarjeta] = useState<TarjetaVenta | null>(null)
  const [premio, setPremio] = useState<PremioConsultado | null>(null)
  const { pedidos, limpiarNuevos, recargar: recargarPedidos } = usePedidos(standId)
  const abierto = pedidos.find((p) => p.id === abiertoId) ?? null
  const { versionCatalogo } = useCola()
  const { enLinea } = useRed()

  // El catálogo guardado cambia al vender o al sincronizar: lo releemos.
  useEffect(() => {
    setProductos(leer(CLAVES.productos(standId), []))
  }, [standId, versionCatalogo])

  async function cargar() {
    try {
      const [ps, ls] = await Promise.all([getProductos(standId), getListas(standId)])
      guardarCatalogo(standId, ps)
      guardar(CLAVES.listas(standId), ls)
      setListas(ls)
    } catch {
      // Sin conexión: seguimos con el catálogo guardado.
    }
  }

  // Al abrir la caja y cada vez que vuelve la conexión.
  useEffect(() => {
    if (enLinea) cargar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [standId, enLinea])
  // Stock en vivo: lo que venden las otras cajas del stand se ve aquí en ≤ 10 s (y al volver a la pestaña).
  useCadaRato(cargar, 10_000)

  // Si otra caja vendió lo que está en este carrito, se baja la cantidad o se quita, y se avisa.
  useEffect(() => {
    const avisos: string[] = []
    const nuevo: Record<string, number> = {}
    let cambio = false
    for (const [id, cantidad] of Object.entries(carrito)) {
      const p = productos.find((x) => x.id === id)
      if (!p || cantidad <= p.stock) {
        nuevo[id] = cantidad
        continue
      }
      cambio = true
      if (p.stock > 0) {
        nuevo[id] = p.stock
        avisos.push(`Otra caja vendió «${p.nombre}»: ahora quedan ${p.stock}, se bajó la cantidad.`)
      } else avisos.push(`Otra caja vendió el último «${p.nombre}»: se quitó del carrito.`)
    }
    if (!cambio) return
    setCarrito(nuevo)
    setVentaId(null) // si estaba cobrando, que vuelva a revisar el total
    setAviso({ tipo: 'error', texto: avisos.join(' ') })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productos])

  // Si otra caja cobra o cancela el pedido que está abierto a la derecha (o en este carrito), se avisa.
  const pedidosAntes = useRef(pedidos)
  useEffect(() => {
    const antes = pedidosAntes.current
    pedidosAntes.current = pedidos
    const sigue = (id: string) => pedidos.some((p) => p.id === id)
    const vigilados = [abiertoId, pedido?.id].filter((id): id is string => !!id && !sigue(id) && antes.some((p) => p.id === id))
    if (!vigilados.length) return
    const id = vigilados[0]
    const numero = antes.find((p) => p.id === id)?.numero ?? ''
    if (abiertoId === id) setAbiertoId(null)
    if (pedido?.id === id) {
      setPedido(null)
      setCarrito({})
      setVentaId(null)
    }
    getPedidos(standId, ['cobrado', 'cancelado'])
      .then((ps) => ps.find((p) => p.id === id)?.estado)
      .catch(() => undefined)
      .then((estado) =>
        setAviso({
          tipo: 'aviso',
          texto:
            estado === 'cancelado'
              ? `Otra caja canceló el pedido ${numero}.`
              : estado === 'cobrado'
                ? `Lo cobró otra caja: el pedido ${numero} ya está cobrado.`
                : `El pedido ${numero} ya no está abierto (lo atendió otra caja).`,
        }),
      )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedidos])

  const items: ItemVenta[] = useMemo(
    () => Object.entries(carrito).map(([productoId, cantidad]) => ({ productoId, cantidad })),
    [carrito],
  )
  const subtotal = totalUsd(items, productos, listaId)
  // El premio rebaja el total igual que en el backend; el cobro se cuadra contra lo rebajado.
  const descuento = descuentoDe(premio, items, productos, listaId, subtotal)
  const total = r2(subtotal - descuento.usd)
  const bsPorUsd = tasa?.bsPorUsd ?? 0

  function cambiar(p: Producto, delta: number) {
    setAviso(null)
    setCarrito((c) => {
      const cantidad = Math.min(p.stock, Math.max(0, (c[p.id] ?? 0) + delta))
      const { [p.id]: _, ...resto } = c
      return cantidad > 0 ? { ...resto, [p.id]: cantidad } : resto
    })
  }

  /** Carga las líneas del pedido en el carrito (sin pasar del stock) y abre el cobro. */
  function cobrarPedido(p: Pedido) {
    const nuevo: Record<string, number> = {}
    const faltan: string[] = []
    for (const l of p.lineas) {
      const prod = productos.find((x) => x.id === l.productoId)
      const cantidad = Math.min(l.cantidad, prod?.stock ?? 0)
      if (cantidad > 0) nuevo[l.productoId] = cantidad
      if (cantidad < l.cantidad) faltan.push(`${l.nombre} (pidió ${l.cantidad}, hay ${prod?.stock ?? 0})`)
    }
    setCarrito(nuevo)
    setPedido(p)
    setListaId('base')
    setAbiertoId(null) // vuelve al carrito con el pedido cargado; la pastilla dice "En el carrito"
    setAviso(faltan.length ? { tipo: 'error', texto: `No alcanza el stock: ${faltan.join(', ')}.` } : null)
    setVentaId(Object.keys(nuevo).length && !faltan.length ? crypto.randomUUID() : null)
  }

  async function confirmar(pagos: Pago[], vuelto: ParteVuelto[]) {
    if (!ventaId || !tasa) return
    try {
      const nueva = {
        id: ventaId,
        standId,
        hechaEn: ahoraVenezuela(),
        tasa: tasa.bsPorUsd, // la tasa guardada en el dispositivo
        listaId,
        items,
        pagos,
        vuelto,
        sinConexion: false,
        ...(pedido ? { pedidoId: pedido.id } : {}),
        ...(tasasDeLaVenta(tasa.bsPorUsd) ? { tasas: tasasDeLaVenta(tasa.bsPorUsd) } : {}),
        ...(tarjeta ? { tarjetaCodigo: tarjeta.codigo } : {}),
        ...(premio ? { recompensaCodigo: premio.codigo } : {}),
      }
      const r = await vender(nueva)
      setPedido(null)
      setTarjeta(null)
      setPremio(null)
      if (r.tipo === 'en_linea') recargarPedidos()
      setRecibo(
        r.tipo === 'en_linea'
          ? reciboDeVenta(r.venta, standNombre)
          : reciboDeLocal(nueva, productos, standNombre, descuento.usd),
      )
      setFiesta({ total: usd(r.tipo === 'en_linea' ? r.venta.totalUsd : total), sinInternet: r.tipo !== 'en_linea' })
      setCarrito({})
      setVentaId(null)
      setAviso(
        r.tipo === 'en_linea'
          ? { tipo: 'exito', texto: `Venta registrada: ${usd(r.venta.totalUsd)} · ${bs(r.venta.totalBs)}` }
          : { tipo: 'aviso', texto: `Venta guardada sin internet (${usd(total)}). Se sube sola al volver la conexión.` },
      )
      if (r.tipo === 'en_linea') cargar()
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.codigo === 'SIN_STOCK') cargar()
        if (e.codigo === 'RECOMPENSA_USADA') setPremio(null)
        throw new Error(mensajeErrorVenta(e.codigo, e.message))
      }
      throw new Error(mensajeDeError(e))
    }
  }

  /** El pago reportado se verificó y el pedido se cobró solo: celebración y recibo como una venta normal. */
  async function pedidoCobradoSolo(p: Pedido) {
    setAbiertoId(null)
    if (pedido?.id === p.id) {
      setPedido(null)
      setCarrito({})
      setVentaId(null)
    }
    const ventaId = p.ventaId ?? p.pagoReportado?.ventaId
    const venta = ventaId ? (await getVentas({ standId }).catch(() => [])).find((v) => v.id === ventaId) : undefined
    if (venta) setRecibo(reciboDeVenta(venta, standNombre))
    setFiesta({ total: usd(venta?.totalUsd ?? p.totalUsd), sinInternet: false })
    setAviso({ tipo: 'exito', texto: `Pedido ${p.numero} cobrado con el pago verificado: ${usd(venta?.totalUsd ?? p.totalUsd)}.` })
    cargar()
  }

  return (
    <div className="caja">
      <section>
        <div className="chips">
          <BotonVerQR standId={standId} />
          <span className="chips__titulo">
            <Icono nombre="campana" tam={16} /> Pedidos
          </span>
          <TiraPedidos
            pedidos={pedidos}
            abiertoId={abiertoId}
            cobrandoId={pedido?.id ?? null}
            onAbrir={(p) => {
              limpiarNuevos()
              setAbiertoId((a) => (a === p.id ? null : p.id))
            }}
          />
        </div>
        {listas.length > 1 && (
          <div className="chips">
            <span className="muted pequeno">Lista de precios:</span>
            {listas.map((l) => (
              <button
                key={l.id}
                className={l.id === listaId ? 'activo' : ''}
                onClick={() => setListaId(l.id)}
              >
                {l.nombre}
              </button>
            ))}
          </div>
        )}

        {productos.length === 0 && <p className="muted">No hay productos. Agrégalos en Inventario.</p>}
        <div className="grilla">
          {productos.map((p) => {
            const enCarrito = carrito[p.id] ?? 0
            const agotado = p.stock - enCarrito <= 0
            const precio = precioDe(p, listaId)
            return (
              <button
                key={p.id}
                className={`producto-caja ${enCarrito ? 'producto-caja--elegido' : ''}`}
                style={{ '--tile-fondo': tono(p.nombre)[0], '--tile-tinta': tono(p.nombre)[1] } as CSSProperties}
                disabled={agotado}
                onClick={() => cambiar(p, 1)}
              >
                {enCarrito > 0 && <span key={enCarrito} className="producto-caja__cuenta">{enCarrito}</span>}
                <Monograma nombre={p.nombre} className="producto-caja__emoji" />
                <span className="producto-caja__nombre">{p.nombre}</span>
                <span className="producto-caja__precio">{usd(precio)}</span>
                <span className="producto-caja__bs">{bs(r2(precio * bsPorUsd))}</span>
                <span className={`producto-caja__stock ${p.stock - enCarrito <= (p.stockMinimo ?? STOCK_MINIMO) ? 'aviso' : ''}`}>
                  {p.stock === 0 ? 'Agotado' : `Quedan ${p.stock - enCarrito}`}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {abierto && <div className="hoja-fondo" onClick={() => setAbiertoId(null)} aria-hidden="true" />}
      <aside className={`tarjeta carrito ${abierto ? 'carrito--pedido' : ''}`}>
        {abierto ? (
          <DetallePedido
            key={abierto.id}
            pedido={abierto}
            standNombre={standNombre}
            bsPorUsd={bsPorUsd}
            cobrando={pedido?.id === abierto.id}
            onVolver={() => setAbiertoId(null)}
            onCobrarEnCaja={cobrarPedido}
            onCobradoSolo={pedidoCobradoSolo}
            onCambio={recargarPedidos}
            onYaNoExiste={(p) => {
              setAbiertoId(null)
              if (pedido?.id === p.id) setPedido(null)
              setAviso({ tipo: 'aviso', texto: `Ese pedido (${p.numero}) ya no existe en el servidor: se quitó de la lista. Si el cliente sigue ahí, cóbrale en la caja.` })
              recargarPedidos()
            }}
          />
        ) : (
        <>
        <h2>Carrito</h2>
        {pedido && (
          <div className="pedido-en-carrito">
            <span>Cobrando pedido <strong>{pedido.numero}</strong> · {pedido.cliente.nombre}</span>
            <button
              aria-label="Dejar de cobrar este pedido"
              onClick={() => {
                setPedido(null)
                setCarrito({})
                setVentaId(null)
              }}
            >
              <Icono nombre="cerrar" tam={16} />
            </button>
            {pedido.nota && <span className="pequeno">Nota: {pedido.nota}</span>}
          </div>
        )}
        {items.length === 0 && <p className="muted">Toca un producto para agregarlo.</p>}
        {items.map((it) => {
          const p = productos.find((x) => x.id === it.productoId)
          if (!p) return null
          return (
            <div key={p.id} className="linea">
              <span>
                {p.nombre}
                <br />
                <span className="muted pequeno">{usd(precioDe(p, listaId))} c/u</span>
              </span>
              <span className="linea__cantidad">
                <button onClick={() => cambiar(p, -1)} aria-label="Quitar uno">−</button>
                {it.cantidad}
                <button onClick={() => cambiar(p, 1)} disabled={it.cantidad >= p.stock} aria-label="Agregar uno">+</button>
              </span>
              <strong>{usd(r2(precioDe(p, listaId) * it.cantidad))}</strong>
            </div>
          )
        })}

        {items.length > 0 && !ventaId && (
          <PasaporteCaja
            enLinea={enLinea}
            tarjeta={tarjeta}
            premio={premio}
            descuentoUsd={descuento.usd}
            errorDescuento={descuento.error}
            onTarjeta={setTarjeta}
            onPremio={setPremio}
          />
        )}

        {descuento.usd > 0 && (
          <div className="linea-descuento">
            <span>Subtotal {usd(subtotal)}</span>
            <span>Premio −{usd(descuento.usd)}</span>
          </div>
        )}
        <div className="total">
          <span>Total</span>
          <span>
            <strong>{usd(total)}</strong>
            <br />
            <span className="muted">{bs(r2(total * bsPorUsd))}</span>
          </span>
        </div>

        {aviso && <p className={aviso.tipo}>{aviso.texto}</p>}
        {!tasa && <p className="error">No hay tasa del día guardada.</p>}

        {ventaId && tasa && config ? (
          <>
          {/* Al cobrar (también un pedido del QR) el pasaporte está a la vista, encima de los pagos. */}
          <PasaporteCaja
            fijo
            enLinea={enLinea}
            tarjeta={tarjeta}
            premio={premio}
            descuentoUsd={descuento.usd}
            errorDescuento={descuento.error}
            onTarjeta={setTarjeta}
            onPremio={setPremio}
          />
          <Cobro
            totalUsd={total}
            tasa={tasa.bsPorUsd}
            config={config}
            onConfirmar={confirmar}
            onCancelar={() => setVentaId(null)}
            pagoInicial={
              pedido?.pagoReportado && pedido.pagoReportado.estado !== 'rechazado'
                ? { metodo: pedido.pagoReportado.metodo, monto: pedido.pagoReportado.monto, referencia: pedido.pagoReportado.referencia }
                : null
            }
          />
          </>
        ) : (
          <button
            className="primario grande"
            disabled={items.length === 0 || !tasa || !config || !!descuento.error}
            onClick={() => {
              setAviso(null)
              setVentaId(crypto.randomUUID())
            }}
          >
            Cobrar {usd(total)}
          </button>
        )}
        </>
        )}
      </aside>
      {recibo && <Recibo datos={recibo} config={config} standId={standId} onCerrar={() => setRecibo(null)} />}
      {fiesta && <Celebracion {...fiesta} onFin={terminarFiesta} />}
    </div>
  )
}
