// Datos del recibo digital. Se arma desde la venta del servidor o, sin internet,
// desde la venta de la cola y el catálogo guardado (funciona sin conexión).
import { bs, r2, usd } from './formato'
import { precioDe } from './precios'
import type { Config, Pago, ParteVuelto, Producto, Venta, VentaNueva } from './tipos'

export interface DatosRecibo {
  id: string
  /** Número corto para leerlo en voz alta: los 6 primeros caracteres del id. */
  numero: string
  hechaEn: string
  stand: string
  lineas: { nombre: string; cantidad: number; precioUsd: number; subtotalUsd: number }[]
  /** Rebaja del premio del pasaporte (0 si no hubo). */
  descuentoUsd: number
  totalUsd: number
  totalBs: number
  tasa: number
  /** Código del pasaporte sellado en esta venta. */
  tarjetaCodigo: string | null
  /** null = aún no se sabe (venta en la cola). */
  sellosGanados: number | null
  premiosGanados: string[]
  pagos: Pago[]
  vuelto: ParteVuelto[]
  sinConexion: boolean
  /** Aún en la cola: no ha llegado al servidor. */
  pendiente: boolean
  anulada: { motivo: string } | null
}

export const numeroCorto = (id: string) => id.replace(/-/g, '').slice(0, 6).toUpperCase()

export function reciboDeVenta(v: Venta, stand: string): DatosRecibo {
  return {
    id: v.id,
    numero: numeroCorto(v.id),
    hechaEn: v.hechaEn,
    stand,
    lineas: v.lineas,
    descuentoUsd: v.descuentoUsd ?? 0,
    tarjetaCodigo: v.tarjetaCodigo ?? null,
    sellosGanados: v.sellosGanados ?? 0,
    premiosGanados: v.premiosGanados ?? [],
    totalUsd: v.totalUsd,
    totalBs: v.totalBs,
    tasa: v.tasa,
    pagos: v.pagos,
    vuelto: v.vuelto,
    sinConexion: v.sinConexion,
    pendiente: false,
    anulada: v.anulada ? { motivo: v.anulada.motivo } : null,
  }
}

export function reciboDeLocal(v: VentaNueva, productos: Producto[], stand: string, descuentoUsd = 0): DatosRecibo {
  const lineas = v.items.map((it) => {
    const p = productos.find((x) => x.id === it.productoId)
    const precioUsd = p ? precioDe(p, v.listaId) : 0
    return { nombre: p?.nombre ?? it.productoId, cantidad: it.cantidad, precioUsd, subtotalUsd: r2(precioUsd * it.cantidad) }
  })
  const totalUsd = r2(lineas.reduce((s, l) => s + l.subtotalUsd, 0) - descuentoUsd)
  return {
    id: v.id,
    numero: numeroCorto(v.id),
    hechaEn: v.hechaEn,
    stand,
    lineas,
    descuentoUsd,
    tarjetaCodigo: v.tarjetaCodigo ?? null,
    sellosGanados: null,
    premiosGanados: [],
    totalUsd,
    totalBs: r2(totalUsd * v.tasa),
    tasa: v.tasa,
    pagos: v.pagos,
    vuelto: v.vuelto,
    sinConexion: true,
    pendiente: true,
    anulada: null,
  }
}

/** "¡Sello puesto!" / "¡Ganó un premio!" para el recibo. */
export function mensajesPasaporte(d: DatosRecibo): string[] {
  if (!d.tarjetaCodigo) return []
  if (d.sellosGanados === null) return [`🎫 Pasaporte ${d.tarjetaCodigo}: el sello se pone al subir la venta.`]
  return [
    d.sellosGanados > 0 ? `🎫 ¡Sello puesto en el pasaporte ${d.tarjetaCodigo}!` : `🎫 Pasaporte ${d.tarjetaCodigo}: este stand ya estaba sellado.`,
    ...(d.premiosGanados.length ? [`🎁 ¡Ganó un premio! Código: ${d.premiosGanados.join(', ')}`] : []),
  ]
}

const monto = (n: number, moneda: string) => (moneda === 'USD' ? usd(n) : bs(n))
export const nombreMetodo = (config: Config | null, id: string) =>
  config?.metodosPago.find((m) => m.id === id)?.nombre ?? id

/** Texto plano del recibo (para WhatsApp). */
export function textoRecibo(d: DatosRecibo, config: Config | null): string {
  const fecha = new Date(d.hechaEn).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })
  const filas = [
    `🧾 *${d.stand}*`,
    `Recibo #${d.numero} · ${fecha}`,
    d.anulada ? `*ANULADA*: ${d.anulada.motivo}` : '',
    '',
    ...d.lineas.map((l) => `${l.cantidad} x ${l.nombre}  ${usd(l.subtotalUsd)}`),
    '',
    ...(d.descuentoUsd > 0 ? [`Premio del pasaporte: -${usd(d.descuentoUsd)}`] : []),
    `*Total: ${usd(d.totalUsd)}* (${bs(d.totalBs)})`,
    `Tasa: ${bs(d.tasa)} por $`,
    '',
    d.pagos.length ? 'Pagó:' : 'Sin pago: lo cubrió el premio del pasaporte.',
    ...d.pagos.map((p) => `- ${nombreMetodo(config, p.metodo)}: ${monto(p.monto, p.moneda)}${p.referencia ? ` (ref. ${p.referencia})` : ''}`),
    ...(d.vuelto.length ? ['Vuelto:', ...d.vuelto.map((q) => `- ${monto(q.monto, q.moneda)}`)] : []),
    '',
    ...mensajesPasaporte(d),
    '¡Gracias por tu compra!',
  ]
  return filas.filter((f, i) => f !== '' || filas[i - 1] !== '').join('\n')
}
