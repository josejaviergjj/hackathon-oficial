import { useEffect, useState } from 'react'
import { getProductos, getReporteGeneral, getReporteStand, mensajeDeError } from '../api'
import { urlCatalogo } from '../catalogo/api'
import { bs, diaVenezuela, usd } from '../formato'
import { useRed } from '../red'
import type { Alerta, Config, MontoPorMetodo, PorMoneda, Producto, ReporteGeneral, ReporteStand, StockBajo } from '../tipos'
import { enMoneda, porUsd } from '../monedas'
import { Barras } from './Barras'
import { Cifra } from '../cifra'
import { useCadaRato } from '../vivo'


function useReporte<T>(cargar: (fecha: string) => Promise<T>, deps: unknown[]) {
  const { enLinea } = useRed()
  const [fecha, setFecha] = useState(diaVenezuela())
  const [datos, setDatos] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Se vuelve a pedir cada 15 s: así se ven las ventas de las otras cajas del stand.
  const [vuelta, setVuelta] = useState(0)
  useCadaRato(() => setVuelta((v) => v + 1), 15_000)

  useEffect(() => {
    if (!enLinea) return
    let vivo = true
    cargar(fecha)
      .then((d) => vivo && (setDatos(d), setError(null)))
      .catch((e) => vivo && setError(mensajeDeError(e)))
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fecha, enLinea, vuelta, ...deps])

  return { fecha, setFecha, datos, error, enLinea }
}


function PorMetodo({ filas, config, tasa }: { filas: MontoPorMetodo[]; config: Config | null; tasa: number }) {
  const nombre = (id: string) => config?.metodosPago.find((m) => m.id === id)?.nombre ?? id
  return (
    <Barras
      titulo="Por método de pago"
      subtitulo="Comparados en su valor en $; cada barra dice el monto en su moneda."
      vacio="Sin pagos este día."
      columnas={['Método', 'Monto', '≈ en $']}
      filas={filas.map((f) => {
        const enUsd = f.monto / (porUsd(f.moneda, tasa) || 1)
        return {
          id: f.metodo + f.moneda,
          nombre: nombre(f.metodo),
          valor: enUsd,
          etiqueta: enMoneda(f.monto, f.moneda),
          detalle: f.moneda === 'USD' ? undefined : `≈ ${usd(enUsd)}`,
        }
      })}
    />
  )
}

function Caja({ titulo, montos }: { titulo: string; montos: PorMoneda }) {
  return (
    <section className="tarjeta">
      <h3>{titulo}</h3>
      <div className="dos">
        <Cifra titulo="Dólares" valor={usd(montos.USD)} />
        <Cifra titulo="Bolívares" valor={bs(montos.BS)} />
      </div>
    </section>
  )
}

const NOMBRE_ALERTA: Record<string, string> = {
  PAGO_MOVIL_REPETIDO: 'Pago móvil repetido',
  COBRO_DISTINTO: 'Cobrada con un precio viejo (sin internet)',
  RECOMPENSA_REPETIDA: 'Premio del pasaporte usado dos veces',
  TARJETA_INVALIDA: 'Pasaporte que no existe',
}

function Alertas({ alertas }: { alertas: Alerta[] }) {
  if (alertas.length === 0) return null
  return (
    <section className="tarjeta rechazadas">
      <h3>Alertas</h3>
      <ul>
        {alertas.map((a, i) => (
          <li key={`${a.ventaId ?? a.pedidoId ?? i}-${a.codigo}`}>
            {NOMBRE_ALERTA[a.codigo] ?? a.codigo}: {a.detalle}
            {a.ventaId ? (
              <span className="muted pequeno"> (venta {a.ventaId.slice(0, 8)})</span>
            ) : a.pedidoId ? (
              <span className="muted pequeno"> (pedido {a.pedidoId})</span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}

function ListaStockBajo({ items, conStand }: { items?: StockBajo[]; conStand?: (standId: string) => string }) {
  if (!items?.length) return null
  return (
    <section className="tarjeta stock-bajo">
      <h3>Stock bajo</h3>
      <ul>
        {items.map((p) => (
          <li key={p.productoId}>
            <span className={p.stock === 0 ? 'error' : 'aviso'}>{p.stock === 0 ? 'Agotado' : `Quedan ${p.stock}`}</span>{' '}
            {p.nombre}
            {conStand && <span className="muted pequeno"> · {conStand(p.standId)}</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}

const anuladasTexto = (n?: number) => (n ? `${n} anulada${n === 1 ? '' : 's'}` : undefined)

function SelectorFecha({ fecha, setFecha }: { fecha: string; setFecha: (f: string) => void }) {
  return (
    <label className="selector-fecha">
      Día
      <input type="date" value={fecha} max={diaVenezuela()} onChange={(e) => setFecha(e.target.value || diaVenezuela())} />
    </label>
  )
}

type Vendido = ReporteStand['productos'][number]

const unidades = (n: number) => `${n} u.`
/** "Pulpo reversible ×2 · Llavero ×1 · …": los 3 que más se vendieron (por unidades). */
const masVendidos = (ps: Vendido[]) =>
  [...ps]
    .sort((a, b) => b.cantidad - a.cantidad || b.totalUsd - a.totalUsd)
    .slice(0, 3)
    .map((p) => `${p.nombre} ×${p.cantidad}`)
    .join(' · ')

/** Todos los productos del stand: vendidos hoy, total y stock que queda; el más vendido arriba. */
function ProductosDelStand({ standId, vendidos }: { standId: string; vendidos: Vendido[] }) {
  const [productos, setProductos] = useState<Producto[] | null>(null)
  const cargar = () => {
    getProductos(standId).then(setProductos).catch(() => setProductos((p) => p ?? []))
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(cargar, [standId, vendidos])

  const porId = new Map(vendidos.map((v) => [v.productoId, v]))
  const filas = [
    ...(productos ?? []).map((p) => ({
      id: p.id,
      nombre: p.nombre,
      emoji: p.emoji,
      precio: p.precioUsd as number | null,
      stock: p.stock as number | null,
      minimo: p.stockMinimo ?? 3,
      cantidad: porId.get(p.id)?.cantidad ?? 0,
      totalUsd: porId.get(p.id)?.totalUsd ?? 0,
    })),
    // Vendidos que ya no están en el catálogo (borrados): igual cuentan.
    ...vendidos
      .filter((v) => productos && !productos.some((p) => p.id === v.productoId))
      .map((v) => ({ id: v.productoId, nombre: v.nombre, emoji: '', precio: null, stock: null, minimo: 3, cantidad: v.cantidad, totalUsd: v.totalUsd })),
  ].sort((a, b) => b.cantidad - a.cantidad || b.totalUsd - a.totalUsd || a.nombre.localeCompare(b.nombre))
  const estrella = filas[0]?.cantidad ? filas[0] : null

  return (
    <section className="tarjeta productos-stand">
      <div className="productos-stand__cabeza">
        <h3>Productos</h3>
        {estrella && (
          <p className="productos-stand__estrella">
            El más vendido: <strong>{estrella.nombre}</strong>, {unidades(estrella.cantidad)}, {usd(estrella.totalUsd)}
          </p>
        )}
      </div>
      {!productos ? (
        <p className="muted pequeno">Cargando productos…</p>
      ) : filas.length === 0 ? (
        <p className="muted">Este stand aún no tiene productos.</p>
      ) : (
        <div className="tabla-envoltura">
          <table className="tabla">
            <thead>
              <tr>
                <th>Producto</th>
                <th className="num">Precio</th>
                <th className="num">Vendidos</th>
                <th className="num">Total</th>
                <th className="num">Queda</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.id} className={f.cantidad ? '' : 'productos-stand__sin'}>
                  <td>{f.emoji && <span aria-hidden="true">{f.emoji} </span>}{f.nombre}</td>
                  <td className="num">{f.precio == null ? '—' : usd(f.precio)}</td>
                  <td className="num"><strong>{f.cantidad}</strong></td>
                  <td className="num">{usd(f.totalUsd)}</td>
                  <td className="num">
                    {f.stock == null ? (
                      <span className="muted">—</span>
                    ) : f.stock <= 0 ? (
                      <span className="etiqueta etiqueta--agotado">Agotado</span>
                    ) : (
                      <>
                        {f.stock}
                        {f.stock <= f.minimo && <span className="etiqueta etiqueta--pocos">Quedan pocos</span>}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

/** Reporte del día de un stand (emprendedor, o el organizador desde Stands). */
export function ReporteDelStand({ standId, config }: { standId: string; config: Config | null }) {
  const { fecha, setFecha, datos: r, error, enLinea } = useReporte<ReporteStand>(
    (f) => getReporteStand(standId, f),
    [standId],
  )
  return (
    <div className="pantalla">
      <div className="encabezado">
        <h2>{r?.nombre ?? 'Reporte del día'}</h2>
        <div className="encabezado__acciones">
          <a className="boton boton-catalogo" href={urlCatalogo(standId)} target="_blank" rel="noreferrer">Catálogo ↗</a>
          <SelectorFecha fecha={fecha} setFecha={setFecha} />
        </div>
      </div>
      {!enLinea && <p className="aviso">Sin conexión: el reporte se actualiza al volver el internet. Las ventas pendientes aún no cuentan.</p>}
      {error && <p className="error">{error}</p>}
      {r && (
        <>
          <div className="cifras">
            <Cifra
              titulo="Ventas"
              icono="ventas"
              tono="ok"
              valor={String(r.cantidadVentas)}
              detalle={[r.ventasSinConexion ? `${r.ventasSinConexion} sin internet` : '', anuladasTexto(r.ventasAnuladas) ?? ''].filter(Boolean).join(' · ') || undefined}
            />
            <Cifra titulo="Total" valor={usd(r.totalUsd)} detalle={bs(r.totalBs)} icono="general" destacada />
            <Cifra titulo="Ticket promedio" valor={usd(r.cantidadVentas ? r.totalUsd / r.cantidadVentas : 0)} detalle="por venta" icono="caja" tono="violeta" />
          </div>
          <ProductosDelStand standId={standId} vendidos={r.productos} />
          <Alertas alertas={r.alertas} />
          <ListaStockBajo items={r.stockBajo} />
          {r.caja && (
            <section className="tarjeta">
              <h3>{r.caja.cerradaEn ? 'Último cierre de caja' : 'Caja abierta'}</h3>
              <div className="dos">
                <Cifra titulo="Debería haber" valor={usd(r.caja.esperado.USD)} detalle={bs(r.caja.esperado.BS)} />
                {r.caja.contado && r.caja.diferencia ? (
                  <Cifra
                    titulo="Diferencia (contado − esperado)"
                    valor={usd(r.caja.diferencia.USD)}
                    detalle={bs(r.caja.diferencia.BS)}
                  />
                ) : (
                  <Cifra titulo="Fondo inicial" valor={usd(r.caja.fondo.USD)} detalle={bs(r.caja.fondo.BS)} />
                )}
              </div>
            </section>
          )}
          <div className="rejilla">
            <PorMetodo filas={r.porMetodo} config={config} tasa={r.totalUsd ? r.totalBs / r.totalUsd : 1} />
            <Caja titulo="Efectivo en caja" montos={r.efectivoEnCaja} />
            <Caja titulo="Vuelto entregado" montos={r.vueltoEntregado} />
          </div>
        </>
      )}
    </div>
  )
}

/** Organizador: reporte general de la feria. */
export function ReporteGeneralVista({ config, onVerStand }: { config: Config | null; onVerStand: (standId: string) => void }) {
  const { fecha, setFecha, datos: r, error, enLinea } = useReporte<ReporteGeneral>(getReporteGeneral, [])
  // Los 3 más vendidos de cada stand que vendió (el reporte general no los trae).
  const [top, setTop] = useState<Record<string, string>>({})
  useEffect(() => {
    if (!r) return
    let vivo = true
    const conVentas = r.stands.filter((s) => s.cantidadVentas > 0)
    Promise.all(
      conVentas.map((s) =>
        getReporteStand(s.standId, r.fecha)
          .then((d) => [s.standId, masVendidos(d.productos)] as const)
          .catch(() => [s.standId, ''] as const),
      ),
    ).then((pares) => vivo && setTop(Object.fromEntries(pares)))
    return () => {
      vivo = false
    }
  }, [r])
  return (
    <div className="pantalla">
      <div className="encabezado">
        <SelectorFecha fecha={fecha} setFecha={setFecha} />
      </div>
      {!enLinea && <p className="aviso">Sin conexión: se actualiza al volver el internet.</p>}
      {error && <p className="error">{error}</p>}
      {r && (
        <>
          <div className="cifras">
            <Cifra titulo="Vendido en la feria" valor={usd(r.totalUsd)} detalle={bs(r.totalBs)} icono="general" destacada />
            <Cifra titulo="Ventas" valor={String(r.cantidadVentas)} detalle={anuladasTexto(r.ventasAnuladas) ?? `en ${r.stands.filter((s) => s.cantidadVentas > 0).length} stands`} icono="ventas" tono="ok" />
            <Cifra titulo="Ticket promedio" valor={usd(r.cantidadVentas ? r.totalUsd / r.cantidadVentas : 0)} detalle="por venta" icono="caja" tono="violeta" />
            <Cifra titulo="Tasa" valor={bs(r.tasa)} detalle="por 1 $" icono="tasa" tono="info" />
          </div>
          <Alertas alertas={r.alertas} />
          <ListaStockBajo items={r.stockBajo} conStand={(id) => r.stands.find((s) => s.standId === id)?.nombre ?? id} />
          <Barras
            titulo="Ventas por stand"
            subtitulo="Total del día en $. Toca un stand para ver su reporte."
            vacio="Aún no hay stands."
            columnas={['Stand', 'Total', 'Ventas']}
            filas={r.stands.map((s) => ({
              id: s.standId,
              nombre: s.nombre,
              valor: s.totalUsd,
              etiqueta: usd(s.totalUsd),
              detalle: `${s.cantidadVentas} ${s.cantidadVentas === 1 ? 'venta' : 'ventas'}`,
              nota: top[s.standId] || undefined,
              onClick: () => onVerStand(s.standId),
            }))}
          />
          <div className="rejilla">
            <PorMetodo filas={r.porMetodo} config={config} tasa={r.tasa} />
            <Caja titulo="Efectivo en caja (todos)" montos={r.efectivoEnCaja} />
          </div>
        </>
      )}
    </div>
  )
}
