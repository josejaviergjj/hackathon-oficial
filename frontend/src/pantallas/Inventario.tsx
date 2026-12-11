import { useEffect, useState, type FormEvent } from 'react'
import {
  borrarLista,
  borrarProducto,
  crearLista,
  crearProducto,
  editarProducto,
  getListas,
  getProductos,
  mensajeDeError,
  type CambiosProducto,
} from '../api'
import { CLAVES, guardar, leer } from '../almacenLocal'
import { guardarCatalogo } from '../cola'
import { aNumero, bs, r2, STOCK_MINIMO, stockBajo, usd } from '../formato'
import { LISTA_BASE } from '../precios'
import { useRed } from '../red'
import type { ListaPrecios, Producto, Tasa } from '../tipos'

interface Borrador {
  nombre: string
  emoji: string
  precioUsd: string
  stock: string
  stockMinimo: string
  precios: Record<string, string>
}

const aBorrador = (p: Producto): Borrador => ({
  nombre: p.nombre,
  emoji: p.emoji,
  precioUsd: String(p.precioUsd),
  stock: String(p.stock),
  stockMinimo: String(p.stockMinimo ?? STOCK_MINIMO),
  precios: Object.fromEntries(Object.entries(p.precios ?? {}).map(([k, v]) => [k, String(v)])),
})
const VACIO: Borrador = { nombre: '', emoji: '🛍️', precioUsd: '', stock: '', stockMinimo: String(STOCK_MINIMO), precios: {} }
const entero = (texto: string, porDefecto = 0) => (texto.trim() ? Math.max(0, Math.floor(aNumero(texto))) : porDefecto)

/** Inventario del stand: crear, editar precio/stock, borrar, y listas de precios. */
export function Inventario({ standId, tasa }: { standId: string; tasa: Tasa | null }) {
  const { enLinea } = useRed()
  const [productos, setProductos] = useState<Producto[]>(() => leer(CLAVES.productos(standId), []))
  const [listas, setListas] = useState<ListaPrecios[]>(() => leer(CLAVES.listas(standId), [LISTA_BASE]))
  const [borradores, setBorradores] = useState<Record<string, Borrador>>({})
  const [nuevo, setNuevo] = useState<Borrador>(VACIO)
  const [nombreLista, setNombreLista] = useState('')
  const [mensaje, setMensaje] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null)
  const extras = listas.filter((l) => !l.base)

  async function cargar() {
    try {
      const [ps, ls] = await Promise.all([getProductos(standId), getListas(standId)])
      setProductos(ps)
      setListas(ls)
      guardarCatalogo(standId, ps)
      guardar(CLAVES.listas(standId), ls)
      setBorradores({})
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(e) })
    }
  }

  useEffect(() => {
    if (enLinea) cargar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [standId, enLinea])

  async function hacer(accion: () => Promise<unknown>, exito: string) {
    setMensaje(null)
    try {
      await accion()
      setMensaje({ tipo: 'exito', texto: exito })
      await cargar()
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(e) })
    }
  }

  function preciosDe(b: Borrador, original?: Producto): Record<string, number | null> {
    const r: Record<string, number | null> = {}
    for (const l of extras) {
      const texto = b.precios[l.id]?.trim() ?? ''
      if (texto) r[l.id] = r2(aNumero(texto))
      else if (original?.precios?.[l.id] !== undefined) r[l.id] = null // quitar
    }
    return r
  }

  function crear(e: FormEvent) {
    e.preventDefault()
    const precios = Object.fromEntries(
      Object.entries(preciosDe(nuevo)).filter((x): x is [string, number] => x[1] !== null),
    )
    hacer(
      () =>
        crearProducto(standId, {
          nombre: nuevo.nombre.trim(),
          emoji: nuevo.emoji || '🛍️',
          precioUsd: r2(aNumero(nuevo.precioUsd)),
          stock: entero(nuevo.stock),
          stockMinimo: entero(nuevo.stockMinimo, STOCK_MINIMO),
          precios,
        }).then(() => setNuevo(VACIO)),
      `Producto «${nuevo.nombre}» creado.`,
    )
  }

  function guardarCambios(p: Producto) {
    const b = borradores[p.id]
    if (!b) return
    const cambios: CambiosProducto = {
      nombre: b.nombre.trim(),
      emoji: b.emoji,
      precioUsd: r2(aNumero(b.precioUsd)),
      stock: entero(b.stock),
      stockMinimo: entero(b.stockMinimo, STOCK_MINIMO),
      precios: preciosDe(b, p),
    }
    hacer(() => editarProducto(p.id, cambios), `«${b.nombre}» guardado.`)
  }

  const editar = (id: string, cambios: Partial<Borrador>) =>
    setBorradores((bs) => {
      const p = productos.find((x) => x.id === id)!
      const actual = bs[id] ?? aBorrador(p)
      return { ...bs, [id]: { ...actual, ...cambios, precios: { ...actual.precios, ...cambios.precios } } }
    })

  return (
    <div className="pantalla">
      <h2>Inventario</h2>
      {!enLinea && <p className="aviso">Sin conexión: el inventario se edita cuando vuelva el internet. La caja sigue vendiendo.</p>}
      {mensaje && <p className={mensaje.tipo}>{mensaje.texto}</p>}

      <section className="tarjeta">
        <h3>Listas de precios</h3>
        <p className="muted pequeno">«Detal» es el precio normal. Crea otras (p. ej. Mayor, Estudiante) y ponle a cada producto su precio en esa lista.</p>
        <div className="chips">
          <span className="chip">Detal</span>
          {extras.map((l) => (
            <span key={l.id} className="chip">
              {l.nombre}
              <button
                className="peligro"
                disabled={!enLinea}
                aria-label={`Borrar lista ${l.nombre}`}
                onClick={() => confirm(`¿Borrar la lista «${l.nombre}»?`) && hacer(() => borrarLista(l.id), 'Lista borrada.')}
              >
                ✕
              </button>
            </span>
          ))}
        </div>
        <form
          className="fila"
          onSubmit={(e) => {
            e.preventDefault()
            hacer(() => crearLista(standId, nombreLista.trim()).then(() => setNombreLista('')), 'Lista creada.')
          }}
        >
          <input placeholder="Nueva lista (ej. Mayor)" value={nombreLista} onChange={(e) => setNombreLista(e.target.value)} required />
          <button disabled={!enLinea}>Crear lista</button>
        </form>
      </section>

      <form className="tarjeta" onSubmit={crear}>
        <h3>Nuevo producto</h3>
        <div className="form-producto">
          <label>Emoji<input value={nuevo.emoji} onChange={(e) => setNuevo({ ...nuevo, emoji: e.target.value })} maxLength={4} /></label>
          <label>Nombre<input value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} required /></label>
          <label>Precio $<input inputMode="decimal" value={nuevo.precioUsd} onChange={(e) => setNuevo({ ...nuevo, precioUsd: e.target.value })} required /></label>
          <label>Stock<input inputMode="numeric" value={nuevo.stock} onChange={(e) => setNuevo({ ...nuevo, stock: e.target.value })} required /></label>
          <label title="Avisa en naranja cuando queden estas unidades o menos">Avisar si quedan ≤<input inputMode="numeric" value={nuevo.stockMinimo} onChange={(e) => setNuevo({ ...nuevo, stockMinimo: e.target.value })} /></label>
          {extras.map((l) => (
            <label key={l.id}>
              {l.nombre} $
              <input
                inputMode="decimal"
                placeholder="= Detal"
                value={nuevo.precios[l.id] ?? ''}
                onChange={(e) => setNuevo({ ...nuevo, precios: { ...nuevo.precios, [l.id]: e.target.value } })}
              />
            </label>
          ))}
        </div>
        <button className="primario" disabled={!enLinea}>Agregar producto</button>
      </form>

      <div className="tabla-scroll">
        <table className="tabla">
          <thead>
            <tr>
              <th></th>
              <th>Producto</th>
              <th>Detal $</th>
              {extras.map((l) => <th key={l.id}>{l.nombre} $</th>)}
              <th>Stock</th>
              <th title="Avisa cuando queden estas unidades o menos">Aviso ≤</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {productos.map((p) => {
              const b = borradores[p.id] ?? aBorrador(p)
              const sucio = !!borradores[p.id]
              return (
                <tr key={p.id}>
                  <td><input className="corto" value={b.emoji} onChange={(e) => editar(p.id, { emoji: e.target.value })} /></td>
                  <td><input value={b.nombre} onChange={(e) => editar(p.id, { nombre: e.target.value })} /></td>
                  <td>
                    <input className="corto" inputMode="decimal" value={b.precioUsd} onChange={(e) => editar(p.id, { precioUsd: e.target.value })} />
                    <div className="muted pequeno">{bs(r2(aNumero(b.precioUsd) * (tasa?.bsPorUsd ?? 0)))}</div>
                  </td>
                  {extras.map((l) => (
                    <td key={l.id}>
                      <input
                        className="corto"
                        inputMode="decimal"
                        placeholder={usd(p.precioUsd)}
                        value={b.precios[l.id] ?? ''}
                        onChange={(e) => editar(p.id, { precios: { [l.id]: e.target.value } })}
                      />
                    </td>
                  ))}
                  <td>
                    <input className={`corto ${p.stock === 0 ? 'agotado' : stockBajo(p.stock, p.stockMinimo) ? 'aviso' : ''}`} inputMode="numeric" value={b.stock} onChange={(e) => editar(p.id, { stock: e.target.value })} />
                    {p.stock === 0 ? (
                      <div className="error pequeno">Agotado</div>
                    ) : stockBajo(p.stock, p.stockMinimo) ? (
                      <div className="aviso pequeno">Quedan {p.stock}</div>
                    ) : null}
                  </td>
                  <td>
                    <input className="corto" inputMode="numeric" value={b.stockMinimo} onChange={(e) => editar(p.id, { stockMinimo: e.target.value })} />
                  </td>
                  <td className="acciones">
                    <button className="primario" disabled={!sucio || !enLinea} onClick={() => guardarCambios(p)}>Guardar</button>
                    <button
                      className="peligro"
                      disabled={!enLinea}
                      onClick={() => confirm(`¿Borrar «${p.nombre}»?`) && hacer(() => borrarProducto(p.id), 'Producto borrado.')}
                    >
                      Borrar
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
