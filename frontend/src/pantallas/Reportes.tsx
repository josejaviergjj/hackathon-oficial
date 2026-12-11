import { useEffect, useState } from 'react'
import { getReporteGeneral, getReporteStand, mensajeDeError } from '../api'
import { bs, diaVenezuela, usd } from '../formato'
import { useRed } from '../red'
import type { Alerta, Config, Moneda, MontoPorMetodo, PorMoneda, ReporteGeneral, ReporteStand, StockBajo } from '../tipos'

const enMoneda = (n: number, m: Moneda) => (m === 'USD' ? usd(n) : bs(n))

function useReporte<T>(cargar: (fecha: string) => Promise<T>, deps: unknown[]) {
  const { enLinea } = useRed()
  const [fecha, setFecha] = useState(diaVenezuela())
  const [datos, setDatos] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)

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
  }, [fecha, enLinea, ...deps])

  return { fecha, setFecha, datos, error, enLinea }
}

function Cifra({ titulo, valor, detalle }: { titulo: string; valor: string; detalle?: string }) {
  return (
    <div className="cifra">
      <span className="muted pequeno">{titulo}</span>
      <strong>{valor}</strong>
      {detalle && <span className="muted pequeno">{detalle}</span>}
    </div>
  )
}

function PorMetodo({ filas, config }: { filas: MontoPorMetodo[]; config: Config | null }) {
  const nombre = (id: string) => config?.metodosPago.find((m) => m.id === id)?.nombre ?? id
  return (
    <section className="tarjeta">
      <h3>Por método de pago</h3>
      {filas.length === 0 ? <p className="muted">Sin pagos.</p> : (
        <table className="tabla">
          <tbody>
            {filas.map((f) => (
              <tr key={f.metodo + f.moneda}>
                <td>{nombre(f.metodo)}</td>
                <td className="num">{enMoneda(f.monto, f.moneda)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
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
      <h3>⚠️ Alertas</h3>
      <ul>
        {alertas.map((a) => (
          <li key={a.ventaId + a.codigo}>
            {NOMBRE_ALERTA[a.codigo] ?? a.codigo}: {a.detalle}
            <span className="muted pequeno"> (venta {a.ventaId.slice(0, 8)})</span>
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
      <h3>📦 Stock bajo</h3>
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
        <SelectorFecha fecha={fecha} setFecha={setFecha} />
      </div>
      {!enLinea && <p className="aviso">Sin conexión: el reporte se actualiza al volver el internet. Las ventas pendientes aún no cuentan.</p>}
      {error && <p className="error">{error}</p>}
      {r && (
        <>
          <div className="cifras">
            <Cifra
              titulo="Ventas"
              valor={String(r.cantidadVentas)}
              detalle={[r.ventasSinConexion ? `${r.ventasSinConexion} sin internet` : '', anuladasTexto(r.ventasAnuladas) ?? ''].filter(Boolean).join(' · ') || undefined}
            />
            <Cifra titulo="Total" valor={usd(r.totalUsd)} detalle={bs(r.totalBs)} />
          </div>
          <Alertas alertas={r.alertas} />
          <ListaStockBajo items={r.stockBajo} />
          {r.caja && (
            <section className="tarjeta">
              <h3>{r.caja.cerradaEn ? '🔒 Último cierre de caja' : '🟢 Caja abierta'}</h3>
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
            <PorMetodo filas={r.porMetodo} config={config} />
            <Caja titulo="Efectivo en caja" montos={r.efectivoEnCaja} />
            <Caja titulo="Vuelto entregado" montos={r.vueltoEntregado} />
          </div>
          <section className="tarjeta">
            <h3>Productos vendidos</h3>
            {r.productos.length === 0 ? <p className="muted">Aún no hay ventas este día.</p> : (
              <table className="tabla">
                <thead><tr><th>Producto</th><th className="num">Cant.</th><th className="num">Total</th></tr></thead>
                <tbody>
                  {[...r.productos].sort((a, b) => b.totalUsd - a.totalUsd).map((p) => (
                    <tr key={p.productoId}>
                      <td>{p.nombre}</td>
                      <td className="num">{p.cantidad}</td>
                      <td className="num">{usd(p.totalUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </div>
  )
}

/** Organizador: reporte general de la feria. */
export function ReporteGeneralVista({ config, onVerStand }: { config: Config | null; onVerStand: (standId: string) => void }) {
  const { fecha, setFecha, datos: r, error, enLinea } = useReporte<ReporteGeneral>(getReporteGeneral, [])
  return (
    <div className="pantalla">
      <div className="encabezado">
        <h2>Reporte general</h2>
        <SelectorFecha fecha={fecha} setFecha={setFecha} />
      </div>
      {!enLinea && <p className="aviso">Sin conexión: se actualiza al volver el internet.</p>}
      {error && <p className="error">{error}</p>}
      {r && (
        <>
          <div className="cifras">
            <Cifra titulo="Ventas" valor={String(r.cantidadVentas)} detalle={anuladasTexto(r.ventasAnuladas)} />
            <Cifra titulo="Total" valor={usd(r.totalUsd)} detalle={bs(r.totalBs)} />
            <Cifra titulo="Tasa" valor={bs(r.tasa)} detalle="por 1 $" />
          </div>
          <Alertas alertas={r.alertas} />
          <ListaStockBajo items={r.stockBajo} conStand={(id) => r.stands.find((s) => s.standId === id)?.nombre ?? id} />
          <section className="tarjeta">
            <h3>Por stand</h3>
            <table className="tabla">
              <thead><tr><th>Stand</th><th className="num">Ventas</th><th className="num">Total</th><th></th></tr></thead>
              <tbody>
                {[...r.stands].sort((a, b) => b.totalUsd - a.totalUsd).map((s) => (
                  <tr key={s.standId}>
                    <td>{s.nombre}</td>
                    <td className="num">{s.cantidadVentas}</td>
                    <td className="num">{usd(s.totalUsd)}</td>
                    <td className="num"><button onClick={() => onVerStand(s.standId)}>Ver</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <div className="rejilla">
            <PorMetodo filas={r.porMetodo} config={config} />
            <Caja titulo="Efectivo en caja (todos)" montos={r.efectivoEnCaja} />
          </div>
        </>
      )}
    </div>
  )
}
