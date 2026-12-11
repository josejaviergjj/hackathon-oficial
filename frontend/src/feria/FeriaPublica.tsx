import { useEffect, useMemo, useState } from 'react'
import { bs, usd } from '../formato'
import { Monograma } from '../monograma'
import type { Pedido } from '../catalogo/api'
import { ErrorFeria, getFeria, getPedido, pedirEnFeria, type DatosFeria, type PedidoFeria, type ProductoFeria } from './api'
import './feria.css'
import { ReportarPago } from '../catalogo/ReportarPago'
import { esPedidoPerdido, PedidoPerdido, type PagoBorrador } from '../catalogo/PedidoPerdido'

const CLAVE_CARRITO = 'feria.carrito'
const CLAVE_PEDIDOS = 'feria.misPedidos'
const ESTADO: Record<Pedido['estado'], string> = {
  pendiente: 'Recibido: paga desde aquí o en el stand',
  aceptado: 'Lo están preparando',
  listo: 'Listo: pasa a buscarlo',
  cobrado: 'Pagado. ¡Buen provecho!',
  cancelado: 'Cancelado por el stand',
}

const leerLocal = <T,>(clave: string, porDefecto: T): T => {
  try {
    return JSON.parse(localStorage.getItem(clave) ?? '') as T
  } catch {
    return porDefecto
  }
}

/** /feria: todos los stands, buscador de toda la feria y un solo carrito para pedir en varios. */
export default function FeriaPublica() {
  const [datos, setDatos] = useState<DatosFeria | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [abierto, setAbierto] = useState<string | null>(null)
  const [carrito, setCarrito] = useState<Record<string, number>>(() => leerLocal(CLAVE_CARRITO, {}))
  const [verCarrito, setVerCarrito] = useState(false)
  const [misPedidos, setMisPedidos] = useState<PedidoFeria[]>(() => leerLocal(CLAVE_PEDIDOS, []))
  const [pagando, setPagando] = useState<string | null>(null)
  /** Lo que el comprador ya había escrito para el pago de un pedido que se perdió. */
  const [borradores, setBorradores] = useState<Record<string, PagoBorrador>>({})
  const [reenviando, setReenviando] = useState<string | null>(null)
  const [errorReenvio, setErrorReenvio] = useState<{ id: string; texto: string } | null>(null)
  const marcarPerdido = (id: string) => setMisPedidos((ps) => ps.map((x) => (x.id === id ? { ...x, perdido: true } : x)))

  /** Vuelve a crear un pedido perdido (solo los productos de ese stand) y deja al comprador listo para pagar. */
  async function reenviar(p: PedidoFeria) {
    setReenviando(p.id)
    setErrorReenvio(null)
    try {
      const r = await pedirEnFeria({
        cliente: p.cliente,
        items: p.lineas.map((l) => ({ productoId: l.productoId, cantidad: l.cantidad })),
        nota: p.nota,
      })
      const nuevo = r.pedidos[0]
      if (!nuevo) throw new Error('No se pudo enviar el pedido.')
      setMisPedidos((ps) => ps.map((x) => (x.id === p.id ? { ...nuevo, stand: nuevo.stand ?? p.stand } : x)))
      setBorradores(({ [p.id]: b, ...resto }) => (b ? { ...resto, [nuevo.id]: b } : resto))
      setPagando(nuevo.id)
    } catch (e) {
      setErrorReenvio({ id: p.id, texto: e instanceof Error ? e.message : String(e) })
    } finally {
      setReenviando(null)
    }
  }

  useEffect(() => {
    document.title = 'Feria de emprendedores'
    getFeria()
      .then(setDatos)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }, [])

  useEffect(() => localStorage.setItem(CLAVE_CARRITO, JSON.stringify(carrito)), [carrito])
  useEffect(() => localStorage.setItem(CLAVE_PEDIDOS, JSON.stringify(misPedidos)), [misPedidos])

  // Sigue el estado de mis pedidos cada 8 s.
  useEffect(() => {
    const abiertos = misPedidos.filter((p) => p.estado !== 'cobrado' && p.estado !== 'cancelado' && !p.perdido)
    if (!abiertos.length) return
    const revisar = async () => {
      const perdidos: string[] = []
      const nuevos = await Promise.all(
        abiertos.map((p) =>
          getPedido(p.id).catch((e) => {
            if (esPedidoPerdido(e)) perdidos.push(p.id) // el servidor se reinició y ya no lo tiene
            return null
          }),
        ),
      )
      setMisPedidos((ps) =>
        ps.map((p) => ({ ...p, ...(nuevos.find((n) => n?.id === p.id) ?? {}), ...(perdidos.includes(p.id) ? { perdido: true } : {}) })),
      )
    }
    const t = setInterval(revisar, 8000)
    return () => clearInterval(t)
  }, [misPedidos])

  const productos = useMemo(() => datos?.productos ?? [], [datos])
  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos])
  const encontrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    if (!q) return []
    return productos.filter((p) => `${p.nombre} ${p.stand} ${p.descripcion ?? ''}`.toLowerCase().includes(q))
  }, [busqueda, productos])

  const lineas = Object.entries(carrito)
    .map(([id, cantidad]) => ({ producto: porId.get(id), cantidad }))
    .filter((l): l is { producto: ProductoFeria; cantidad: number } => !!l.producto && l.cantidad > 0)
  const cantidad = lineas.reduce((s, l) => s + l.cantidad, 0)
  const totalUsd = lineas.reduce((s, l) => s + l.cantidad * l.producto.precioUsd, 0)

  const poner = (id: string, delta: number) =>
    setCarrito((c) => {
      const n = Math.max(0, (c[id] ?? 0) + delta)
      const { [id]: _, ...resto } = c
      return n ? { ...resto, [id]: n } : resto
    })

  if (error)
    return (
      <main className="fe fe--vacia">
        <h1>No se pudo abrir la feria</h1>
        <p>{error}</p>
        <button onClick={() => location.reload()}>Reintentar</button>
      </main>
    )
  if (!datos)
    return (
      <main className="fe fe--vacia">
        <div className="fe-cargando" />
        <p>Abriendo la feria…</p>
      </main>
    )

  const { feria, tasa, stands } = datos
  const conProductos = stands.filter((s) => s.cantidadProductos > 0)

  return (
    <main className="fe" style={{ '--fe-color': feria.color } as React.CSSProperties}>
      <header className="fe-hero">
        <div className="fe-hero__fondo" aria-hidden="true" />
        <div className="fe-hero__contenido">
          <span className="fe-hero__marca">
            {feria.logo ? <img src={feria.logo} alt="" /> : <img src="/icono.svg" alt="" />}
            Caja de feria
          </span>
          <h1>{feria.nombre}</h1>
          {feria.eslogan && <p className="fe-hero__eslogan">{feria.eslogan}</p>}
          <div className="fe-hero__datos">
            <span>{conProductos.length} tiendas</span>
            <span>{productos.length} productos</span>
            <span>{stands.filter((s) => s.cajaAbierta).length} atendiendo ahora</span>
            {feria.lugar && <span>{feria.lugar}</span>}
            {feria.horario && <span>{feria.horario}</span>}
          </div>
          <label className="fe-buscar">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input
              type="search"
              placeholder="¿Qué se te antoja? Arepa, café, torta…"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              aria-label="Buscar en toda la feria"
            />
          </label>
        </div>
      </header>

      {misPedidos.length > 0 && (
        <section className="fe-seccion">
          <div className="fe-titulo">
            <h2>Tus pedidos</h2>
            <button className="fe-enlace" onClick={() => setMisPedidos((ps) => ps.filter((p) => p.estado !== 'cobrado' && p.estado !== 'cancelado'))}>
              Quitar los terminados
            </button>
          </div>
          <div className="fe-pedidos">
            {misPedidos.map((p) => (
              <article key={p.id} className={`fe-pedido fe-pedido--${p.estado} ${pagando === p.id ? 'fe-pedido--pagando' : ''}`}>
                <div className="fe-pedido__fila">
                  <strong className="fe-pedido__numero">{p.numero}</strong>
                  <div>
                    <b>{p.stand}</b>
                    <span>{p.perdido ? 'No está en el sistema' : p.pagoReportado ? 'Pago reportado' : ESTADO[p.estado]}</span>
                  </div>
                  <span className="fe-pedido__total">{usd(p.totalUsd)}</span>
                </div>
                {p.perdido ? (
                  <PedidoPerdido
                    enviando={reenviando === p.id}
                    error={errorReenvio?.id === p.id ? errorReenvio.texto : null}
                    onReenviar={() => reenviar(p)}
                    onDescartar={() => setMisPedidos((ps) => ps.filter((x) => x.id !== p.id))}
                  />
                ) : (p.estado === 'pendiente' || p.estado === 'aceptado' || p.estado === 'listo' || p.pagoReportado) &&
                  (pagando === p.id || p.pagoReportado ? (
                    <ReportarPago
                      key={p.id}
                      pedido={p}
                      standId={p.standId}
                      onActualizado={(n) => setMisPedidos((ps) => ps.map((x) => (x.id === n.id ? { ...x, ...n } : x)))}
                      borrador={borradores[p.id]}
                      onBorrador={(b) =>
                        setBorradores(({ [p.id]: _viejo, ...resto }) => (b.referencia.trim() ? { ...resto, [p.id]: b } : resto))
                      }
                      onPerdido={(b) => {
                        setBorradores((bs) => ({ ...bs, [p.id]: b }))
                        marcarPerdido(p.id)
                      }}
                    />
                  ) : (
                    <button className="fe-enlace fe-pedido__pagar" onClick={() => setPagando(p.id)}>
                      Pagar desde el teléfono
                    </button>
                  ))}
              </article>
            ))}
          </div>
        </section>
      )}

      {busqueda.trim() ? (
        <section className="fe-seccion">
          <div className="fe-titulo">
            <h2>{encontrados.length ? `${encontrados.length} resultado${encontrados.length === 1 ? '' : 's'}` : 'Nada con ese nombre'}</h2>
          </div>
          <div className="fe-productos">
            {encontrados.map((p) => (
              <TarjetaProducto key={p.id} p={p} enCarrito={carrito[p.id] ?? 0} conStand onPoner={poner} />
            ))}
          </div>
        </section>
      ) : (
        <section className="fe-seccion">
          <div className="fe-titulo">
            <h2>Tiendas de la feria</h2>
            <span className="fe-suave">Tasa del día: {bs(tasa)} por $</span>
          </div>
          <div className="fe-tiendas">
            {conProductos.map((s, i) => {
              const suyos = productos.filter((p) => p.standId === s.id)
              const estaAbierta = abierto === s.id
              return (
                <article
                  key={s.id}
                  className={`fe-tienda ${estaAbierta ? 'fe-tienda--abierta' : ''}`}
                  style={{ '--fe-stand': s.color, animationDelay: `${i * 60}ms` } as React.CSSProperties}
                >
                  <button className="fe-tienda__cabeza" onClick={() => setAbierto(estaAbierta ? null : s.id)} aria-expanded={estaAbierta}>
                    <span className="fe-tienda__logo">{s.logo ? <img src={s.logo} alt="" /> : s.iniciales}</span>
                    <span className="fe-tienda__info">
                      <strong>{s.nombre}</strong>
                      <span>{s.eslogan ?? s.emprendedor ?? ''}</span>
                      <span className="fe-tienda__meta">
                        <span className={`fe-estado ${s.cajaAbierta ? 'fe-estado--si' : ''}`}>
                          {s.cajaAbierta ? 'Atendiendo' : 'Caja cerrada'}
                        </span>
                        {' · '}{s.cantidadProductos} producto{s.cantidadProductos === 1 ? '' : 's'}{s.desdeUsd != null && ` · desde ${usd(s.desdeUsd)}`}
                      </span>
                    </span>
                    <svg className="fe-tienda__flecha" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                  </button>
                  {estaAbierta && (
                    <div className="fe-tienda__productos">
                      {suyos.map((p) => (
                        <TarjetaProducto key={p.id} p={p} enCarrito={carrito[p.id] ?? 0} onPoner={poner} />
                      ))}
                      <a className="fe-enlace" href={s.catalogo}>Ver el catálogo completo de {s.nombre}</a>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        </section>
      )}

      <footer className="fe-pie">
        <span>Pide en varias tiendas con un solo carrito y paga en cada stand.</span>
        <a href="/entrar">¿Tienes un stand? Entra a tu caja</a>
      </footer>

      {cantidad > 0 && !verCarrito && (
        <button className="fe-barra" onClick={() => setVerCarrito(true)}>
          <span className="fe-barra__cuenta">{cantidad}</span>
          Ver mi pedido
          <span className="fe-barra__total">{usd(totalUsd)} · {bs(totalUsd * tasa)}</span>
        </button>
      )}

      {verCarrito && (
        <CarritoFeria
          lineas={lineas}
          tasa={tasa}
          onPoner={poner}
          onCerrar={() => setVerCarrito(false)}
          onPedido={(ps) => {
            setMisPedidos((viejos) => [...ps, ...viejos])
            setCarrito({})
            window.scrollTo({ top: 0, behavior: 'smooth' })
          }}
        />
      )}
    </main>
  )
}

function TarjetaProducto({
  p,
  enCarrito,
  conStand,
  onPoner,
}: {
  p: ProductoFeria
  enCarrito: number
  conStand?: boolean
  onPoner: (id: string, delta: number) => void
}) {
  return (
    <div className={`fe-producto ${p.disponible ? '' : 'fe-producto--agotado'}`}>
      <Monograma nombre={p.nombre} className="fe-producto__mono" />
      <div className="fe-producto__texto">
        <strong>{p.nombre}</strong>
        {conStand && <span className="fe-producto__stand">{p.stand}</span>}
        {p.descripcion && <span className="fe-suave">{p.descripcion}</span>}
        <span className="fe-producto__precio">
          {usd(p.precioUsd)} <small>{bs(p.precioBs)}</small>
        </span>
      </div>
      {!p.disponible ? (
        <span className="fe-agotado">Agotado</span>
      ) : enCarrito ? (
        <span className="fe-cantidad">
          <button aria-label={`Quitar un ${p.nombre}`} onClick={() => onPoner(p.id, -1)}>−</button>
          <b>{enCarrito}</b>
          <button aria-label={`Agregar otro ${p.nombre}`} onClick={() => onPoner(p.id, 1)}>+</button>
        </span>
      ) : (
        <button className="fe-agregar" onClick={() => onPoner(p.id, 1)}>Agregar</button>
      )}
    </div>
  )
}

function CarritoFeria({
  lineas,
  tasa,
  onPoner,
  onCerrar,
  onPedido,
}: {
  lineas: { producto: ProductoFeria; cantidad: number }[]
  tasa: number
  onPoner: (id: string, delta: number) => void
  onCerrar: () => void
  onPedido: (pedidos: PedidoFeria[]) => void
}) {
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [nota, setNota] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hechos, setHechos] = useState<PedidoFeria[] | null>(null)

  const grupos = new Map<string, { stand: string; lineas: typeof lineas }>()
  for (const l of lineas) {
    const g = grupos.get(l.producto.standId) ?? { stand: l.producto.stand, lineas: [] }
    g.lineas.push(l)
    grupos.set(l.producto.standId, g)
  }
  const total = lineas.reduce((s, l) => s + l.cantidad * l.producto.precioUsd, 0)

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    if (!nombre.trim()) return setError('Escribe tu nombre para que el stand te llame.')
    setEnviando(true)
    setError(null)
    try {
      const r = await pedirEnFeria({
        cliente: { nombre: nombre.trim(), telefono: telefono.trim() || null },
        items: lineas.map((l) => ({ productoId: l.producto.id, cantidad: l.cantidad })),
        nota: nota.trim() || null,
      })
      setHechos(r.pedidos)
      onPedido(r.pedidos)
    } catch (e) {
      setError(
        e instanceof ErrorFeria && e.codigo === 'SIN_STOCK'
          ? `${e.message} No se envió ningún pedido: quita ese producto y vuelve a intentar.`
          : e instanceof Error
            ? e.message
            : String(e),
      )
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="fe-velo" onClick={onCerrar}>
      <aside className="fe-carrito" role="dialog" aria-modal="true" aria-label="Tu pedido" onClick={(e) => e.stopPropagation()}>
        <header className="fe-carrito__cabeza">
          <h2>{hechos ? '¡Pedido enviado!' : 'Tu pedido'}</h2>
          <button className="fe-cerrar" aria-label="Cerrar" onClick={onCerrar}>
            <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </header>

        {hechos ? (
          <div className="fe-hecho">
            <p>Paga cada pedido desde "Tus pedidos" (pago móvil, transferencia…) o en cada stand con tu número.</p>
            {hechos.map((p) => (
              <div key={p.id} className="fe-hecho__fila">
                <strong className="fe-pedido__numero">{p.numero}</strong>
                <span>{p.stand}</span>
                <span>{usd(p.totalUsd)}</span>
              </div>
            ))}
            <button className="fe-principal" onClick={onCerrar}>Listo</button>
          </div>
        ) : lineas.length === 0 ? (
          <p className="fe-suave">Tu carrito está vacío.</p>
        ) : (
          <form onSubmit={enviar} className="fe-carrito__cuerpo">
            {[...grupos.entries()].map(([id, g]) => {
              const sub = g.lineas.reduce((s, l) => s + l.cantidad * l.producto.precioUsd, 0)
              return (
                <section key={id} className="fe-grupo">
                  <div className="fe-grupo__titulo">
                    <strong>{g.stand}</strong>
                    <span>{usd(sub)}</span>
                  </div>
                  {g.lineas.map((l) => (
                    <div key={l.producto.id} className="fe-linea">
                      <span>{l.producto.nombre}</span>
                      <span className="fe-cantidad fe-cantidad--chica">
                        <button type="button" onClick={() => onPoner(l.producto.id, -1)}>−</button>
                        <b>{l.cantidad}</b>
                        <button type="button" onClick={() => onPoner(l.producto.id, 1)}>+</button>
                      </span>
                      <span className="fe-linea__monto">{usd(l.cantidad * l.producto.precioUsd)}</span>
                    </div>
                  ))}
                </section>
              )
            })}
            <div className="fe-total">
              <span>Total</span>
              <strong>{usd(total)}</strong>
              <small>{bs(total * tasa)}</small>
            </div>
            <p className="fe-suave fe-nota">
              Se crea un pedido en cada tienda ({grupos.size}). Si algo se agotó, no se envía ninguno.
            </p>
            <label>Tu nombre<input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} required /></label>
            <label>Teléfono (opcional)<input value={telefono} onChange={(e) => setTelefono(e.target.value)} inputMode="tel" maxLength={20} /></label>
            <label>Nota para los stands (opcional)<input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={140} /></label>
            {error && <p className="fe-error">{error}</p>}
            <button className="fe-principal" disabled={enviando}>
              {enviando ? 'Enviando…' : `Enviar pedido · ${usd(total)}`}
            </button>
          </form>
        )}
      </aside>
    </div>
  )
}
