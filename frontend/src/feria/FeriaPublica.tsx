import { useEffect, useMemo, useState } from 'react'
import { bs, usd } from '../formato'
import { Monograma } from '../monograma'
import type { Pedido } from '../catalogo/api'
import { ErrorFeria, getFeria, getPedido, pedirEnFeria, type DatosFeria, type PedidoFeria, type ProductoFeria } from './api'
import './feria.css'
import { CLAVES, leer } from '../almacenLocal'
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

/** Rubros de la feria: se deducen del nombre y el eslogan de cada stand. */
const RUBROS: { id: string; nombre: string; patron: RegExp }[] = [
  { id: 'tejidos', nombre: 'Tejidos', patron: /tejid|amigurumi|crochet/i },
  { id: 'dulces', nombre: 'Dulces', patron: /dulce|galleta|marquesa|postre|torta|brownie|bloom/i },
  { id: 'accesorios', nombre: 'Accesorios', patron: /accesori|collar|pulsera|zarcillo|anillo|joya/i },
  { id: 'belleza', nombre: 'Maquillaje', patron: /maquillaje|makeup|piel|cosm/i },
  { id: 'posters', nombre: 'Pósters', patron: /p[oó]ster|videojuego|gamer|l[aá]mina/i },
]
const rubroDe = (s: { nombre: string; eslogan: string | null }) =>
  RUBROS.find((r) => r.patron.test(`${s.nombre} ${s.eslogan ?? ''}`))?.id ?? 'otros'

/** Si este dispositivo ya tiene una caja abierta, el botón dice «Ir a mi caja». */
const haySesion = !!leer(CLAVES.sesion, null)

const conPunto = (t: string) => (/[.!?…]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`)

const Flecha = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="fe-ico"><path d="M7 17 17 7M9 7h8v8" /></svg>
)

const leerLocal = <T,>(clave: string, porDefecto: T): T => {
  try {
    return JSON.parse(localStorage.getItem(clave) ?? '') as T
  } catch {
    return porDefecto
  }
}

/**
 * /feria: todos los stands, buscador de toda la feria y un solo carrito para pedir en varios.
 * Con `enApp` se muestra dentro de la app (barra lateral y cabecera de la caja): sin los
 * enlaces para entrar a la caja, porque ya se está dentro.
 */
export default function FeriaPublica({ enApp = false }: { enApp?: boolean } = {}) {
  const [datos, setDatos] = useState<DatosFeria | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [abierto, setAbierto] = useState<string | null>(null)
  const [rubro, setRubro] = useState('todos')
  const [verPedidos, setVerPedidos] = useState(false)
  const [recienPedido, setRecienPedido] = useState(false)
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
    if (!enApp) document.title = 'Feria de emprendedores' // dentro de la app el título es el de la caja
  }, [enApp])

  useEffect(() => {
    getFeria()
      .then(setDatos)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }, [])

  // Escape cierra el panel del stand o el carrito.
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setAbierto(null)
      setVerCarrito(false)
      setVerPedidos(false)
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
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
  const atendiendo = conProductos.filter((s) => s.cajaAbierta).length
  const rubros = RUBROS.filter((r) => conProductos.some((s) => rubroDe(s) === r.id))
  const visibles = conProductos
    .filter((s) => rubro === 'todos' || rubroDe(s) === rubro)
    .sort((a, b) => Number(b.cajaAbierta) - Number(a.cajaAbierta))
  const destacados = productos.filter((p) => p.destacado && p.disponible).slice(0, 10)
  const standAbierto = conProductos.find((s) => s.id === abierto) ?? null

  return (
    <main className={`fe ${enApp ? 'fe--en-app' : ''}`}>
      <header className="fe-hero">
        <div className="fe-hero__contenido">
          <div className="fe-hero__barra">
          <span className="fe-marca">
            <span className="fe-marca__logo">{feria.logo ? <img src={feria.logo} alt="" /> : <img src="/icono.svg" alt="" />}</span>
            <span>
              <b>Caja de feria</b>
              <small>{feria.lugar ?? 'Para ferias de emprendedores'}</small>
            </span>
          </span>
          {!enApp && <a className="fe-entrar" href="/entrar">{haySesion ? 'Ir a mi caja' : 'Entrar a mi caja'} <Flecha /></a>}
          </div>
          <h1>{feria.nombre}</h1>
          <p className="fe-hero__eslogan">
            {conPunto(feria.eslogan ?? 'Todos los stands en un solo lugar')} Pide en varias tiendas con un solo carrito y paga desde tu teléfono.
          </p>
          <div className="fe-chips">
            <span className="fe-chip fe-chip--vivo"><i aria-hidden="true" />{atendiendo} atendiendo ahora</span>
            <span className="fe-chip">{conProductos.length} tiendas · {productos.length} productos</span>
            <span className="fe-chip">1 $ = {bs(tasa)}</span>
            {feria.horario && <span className="fe-chip">{feria.horario}</span>}
          </div>
          {misPedidos.length > 0 && (
            <button className="fe-mis-pedidos" onClick={() => setVerPedidos(true)}>
              Tus pedidos
              <span>{misPedidos.filter((p) => p.estado !== 'cobrado' && p.estado !== 'cancelado').length || misPedidos.length}</span>
            </button>
          )}
          <label className="fe-buscar">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input
              type="search"
              placeholder="Busca en toda la feria: amigurumi, galletas, collar, póster…"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              aria-label="Buscar en toda la feria"
            />
          </label>
        </div>
      </header>

      {busqueda.trim() ? (
        <section className="fe-seccion">
          <div className="fe-titulo">
            <h2>{encontrados.length ? `${encontrados.length} resultado${encontrados.length === 1 ? '' : 's'} para «${busqueda.trim()}»` : `Nada con «${busqueda.trim()}»`}</h2>
            <button className="fe-enlace" onClick={() => setBusqueda('')}>Ver todas las tiendas</button>
          </div>
          {encontrados.length === 0 && <p className="fe-suave">Prueba con otra palabra o mira las tiendas por rubro.</p>}
          <div className="fe-productos">
            {encontrados.map((p) => (
              <TarjetaProducto key={p.id} p={p} enCarrito={carrito[p.id] ?? 0} conStand onPoner={poner} />
            ))}
          </div>
        </section>
      ) : (
        <>
          {destacados.length > 0 && (
            <section className="fe-seccion">
              <div className="fe-titulo">
                <h2>Destacados de la feria</h2>
                <span className="fe-suave">Agrégalo directo a tu pedido</span>
              </div>
              <div className="fe-tira">
                {destacados.map((p) => (
                  <div key={p.id} className={`fe-destacado ${carrito[p.id] ? 'fe-destacado--puesto' : ''}`}>
                    <Monograma nombre={p.nombre} className="fe-destacado__mono" />
                    <span className="fe-destacado__stand">{p.stand}</span>
                    <strong>{p.nombre}</strong>
                    <span className="fe-destacado__pie">
                      <span className="fe-precio">{usd(p.precioUsd)}<small>{bs(p.precioBs)}</small></span>
                      <Control p={p} enCarrito={carrito[p.id] ?? 0} onPoner={poner} />
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="fe-seccion">
            <div className="fe-titulo">
              <h2>Tiendas de la feria</h2>
              <span className="fe-suave">{visibles.length} de {conProductos.length}</span>
            </div>
            {rubros.length > 1 && (
              <div className="fe-rubros" role="tablist" aria-label="Filtrar por rubro">
                {[{ id: 'todos', nombre: 'Todas' }, ...rubros].map((r) => (
                  <button
                    key={r.id}
                    role="tab"
                    aria-selected={rubro === r.id}
                    className={`fe-rubro ${rubro === r.id ? 'fe-rubro--activo' : ''}`}
                    onClick={() => setRubro(r.id)}
                  >
                    {r.nombre}
                    <span>{r.id === 'todos' ? conProductos.length : conProductos.filter((s) => rubroDe(s) === r.id).length}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="fe-tiendas">
              {visibles.map((s, i) => {
                const muestra = productos.filter((p) => p.standId === s.id && p.disponible).slice(0, 3)
                return (
                  <article
                    key={s.id}
                    className={`fe-tienda ${s.cajaAbierta ? '' : 'fe-tienda--cerrada'}`}
                    style={{ '--fe-stand': s.color, animationDelay: `${Math.min(i, 8) * 40}ms` } as React.CSSProperties}
                  >
                    <div className="fe-tienda__cabeza">
                      <span className="fe-tienda__logo">{s.logo ? <img src={s.logo} alt="" /> : s.iniciales}</span>
                      <span className="fe-tienda__info">
                        <strong>{s.nombre}</strong>
                        <span>{s.eslogan ?? s.emprendedor ?? ''}</span>
                      </span>
                      <span className={`fe-estado ${s.cajaAbierta ? 'fe-estado--si' : ''}`}>{s.cajaAbierta ? 'Atendiendo' : 'Cerrado'}</span>
                    </div>
                    <ul className="fe-tienda__muestra">
                      {muestra.map((p) => (
                        <li key={p.id}><span>{p.nombre}</span><b>{usd(p.precioUsd)}</b></li>
                      ))}
                    </ul>
                    <div className="fe-tienda__pie">
                      <span className="fe-suave">
                        {s.desdeUsd != null ? `Desde ${usd(s.desdeUsd)}` : `${s.cantidadProductos} productos`}
                      </span>
                      <a className="fe-catalogo" href={s.catalogo} aria-label={`Catálogo de ${s.nombre}`}>Catálogo <Flecha /></a>
                      <button className="fe-boton" onClick={() => setAbierto(s.id)}>Ver productos</button>
                    </div>
                  </article>
                )
              })}
            </div>
          </section>
        </>
      )}

      <footer className="fe-pie">
        <span>Un solo carrito para toda la feria: se crea un pedido en cada tienda y pagas desde tu teléfono o en el stand.</span>
        {!enApp && <a href="/entrar">¿Tienes un stand? Entra a tu caja <Flecha /></a>}
      </footer>

      {cantidad > 0 && !verCarrito && !standAbierto && (
        <button className="fe-barra" onClick={() => setVerCarrito(true)}>
          <span className="fe-barra__cuenta">{cantidad}</span>
          Ver mi pedido
          <span className="fe-barra__total">{usd(totalUsd)} · {bs(totalUsd * tasa)}</span>
        </button>
      )}

      {standAbierto && (
        <div className="fe-velo" onClick={() => setAbierto(null)}>
          <aside
            className="fe-panel fe-panel--stand"
            role="dialog"
            aria-modal="true"
            aria-label={standAbierto.nombre}
            style={{ '--fe-stand': standAbierto.color } as React.CSSProperties}
            onClick={(e) => e.stopPropagation()}
          >
            <header className="fe-panel__cabeza">
              <span className="fe-tienda__logo">{standAbierto.logo ? <img src={standAbierto.logo} alt="" /> : standAbierto.iniciales}</span>
              <span className="fe-tienda__info">
                <strong>{standAbierto.nombre}</strong>
                <span className={`fe-estado ${standAbierto.cajaAbierta ? 'fe-estado--si' : ''}`}>
                  {standAbierto.cajaAbierta ? 'Atendiendo' : 'Caja cerrada'}
                </span>
              </span>
              <button className="fe-cerrar" aria-label="Cerrar" onClick={() => setAbierto(null)}>
                <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </header>
            {standAbierto.eslogan && <p className="fe-suave fe-panel__eslogan">{standAbierto.eslogan}</p>}
            <div className="fe-panel__lista">
              {productos.filter((p) => p.standId === standAbierto.id).map((p) => (
                <TarjetaProducto key={p.id} p={p} enCarrito={carrito[p.id] ?? 0} onPoner={poner} />
              ))}
            </div>
            <div className="fe-panel__pie">
              <a className="fe-catalogo" href={standAbierto.catalogo}>Abrir su catálogo completo <Flecha /></a>
              {cantidad > 0 && (
                <button className="fe-principal" onClick={() => { setAbierto(null); setVerCarrito(true) }}>
                  Ver mi pedido · {usd(totalUsd)}
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {verPedidos && (
        <div className="fe-velo" onClick={() => setVerPedidos(false)}>
          <aside className="fe-panel fe-panel--pedidos" role="dialog" aria-modal="true" aria-label="Tus pedidos" onClick={(e) => e.stopPropagation()}>
          <div className="fe-carrito__cabeza">
            <h2>Tus pedidos</h2>
            <button className="fe-cerrar" aria-label="Cerrar" onClick={() => setVerPedidos(false)}>
              <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </div>
          {misPedidos.length === 0 && <p className="fe-suave">Aún no has hecho pedidos.</p>}
          <div className="fe-titulo">
            <span className="fe-suave">Paga cada uno desde aquí o en su stand con el número.</span>
            <button className="fe-enlace" onClick={() => setMisPedidos((ps) => ps.filter((p) => p.estado !== 'cobrado' && p.estado !== 'cancelado'))}>
              Quitar los terminados
            </button>
          </div>
          <div className="fe-pedidos">
            {misPedidos.map((p) => (
              <article key={p.id} className={`fe-pedido fe-pedido--${p.perdido ? 'perdido' : p.estado} ${pagando === p.id ? 'fe-pedido--pagando' : ''}`}>
                <div className="fe-pedido__fila">
                  <strong className="fe-pedido__numero">{p.numero}</strong>
                  <div>
                    <b>{p.stand}</b>
                    <span className="fe-pedido__estado">{p.perdido ? 'No está en el sistema' : p.pagoReportado ? 'Pago reportado, lo están verificando' : ESTADO[p.estado]}</span>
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
                    <button className="fe-boton fe-pedido__pagar" onClick={() => setPagando(p.id)}>
                      Cómo pagar (teléfono o efectivo)
                    </button>
                  ))}
              </article>
            ))}
          </div>
          </aside>
        </div>
      )}


      {verCarrito && (
        <CarritoFeria
          lineas={lineas}
          tasa={tasa}
          onPoner={poner}
          onCerrar={() => {
            setVerCarrito(false)
            if (recienPedido) setVerPedidos(true) // al cerrar, sus pedidos y el pago a la derecha
            setRecienPedido(false)
          }}
          onPedido={(ps) => {
            setRecienPedido(true)
            setMisPedidos((viejos) => [...ps, ...viejos])
            setCarrito({})
            setPagando(ps[0]?.id ?? null)
          }}
        />
      )}
    </main>
  )
}

/** Agregar, o el contador si ya está en el carrito. */
function Control({ p, enCarrito, onPoner }: { p: ProductoFeria; enCarrito: number; onPoner: (id: string, delta: number) => void }) {
  if (!p.disponible) return <span className="fe-agotado">Agotado</span>
  if (enCarrito)
    return (
      <span className="fe-cantidad">
        <button aria-label={`Quitar un ${p.nombre}`} onClick={() => onPoner(p.id, -1)}>−</button>
        <b>{enCarrito}</b>
        <button aria-label={`Agregar otro ${p.nombre}`} onClick={() => onPoner(p.id, 1)}>+</button>
      </span>
    )
  return (
    <button className="fe-agregar" aria-label={`Agregar ${p.nombre}`} onClick={() => onPoner(p.id, 1)}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      Agregar
    </button>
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
        <span className="fe-precio">
          {usd(p.precioUsd)}<small>{bs(p.precioBs)}</small>
        </span>
      </div>
      <Control p={p} enCarrito={enCarrito} onPoner={onPoner} />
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
            <button className="fe-principal" onClick={onCerrar}>Ver mis pedidos y pagar</button>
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
