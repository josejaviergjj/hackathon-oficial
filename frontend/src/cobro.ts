// Lógica del cobro mixto y del vuelto mixto (Reglas de dinero de CONTRATO.md).
// Sin React ni red: la usa la caja con y sin internet.
//
//   Σ pagos (en USD) − Σ vuelto (en USD) = totalUsd   (± 0,01)
//   Un monto en Bs pasa a USD dividiendo entre la tasa de la venta.
//   Solo el efectivo (métodos con daVuelto) puede dar vuelto.

import { r2 } from './formato'
import type { MetodoPago, Moneda, Pago, ParteVuelto } from './tipos'
import { porUsd } from './monedas'

export const TOLERANCIA_USD = 0.01

// `tasa` es la de Bs; las demás monedas usan su porUsd de /config (monedas.ts).
export const aUsd = (monto: number, moneda: Moneda, tasa: number): number => {
  const p = porUsd(moneda, tasa)
  return p > 0 ? monto / p : 0
}

export const deUsd = (montoUsd: number, moneda: Moneda, tasa: number): number => r2(montoUsd * porUsd(moneda, tasa))

const suma = (xs: { monto: number; moneda: Moneda }[], tasa: number) =>
  xs.reduce((s, x) => s + aUsd(x.monto, x.moneda, tasa), 0)

export interface ResumenPagos {
  pagadoUsd: number
  /** Lo que falta por pagar (0 si ya se cubrió). */
  faltaUsd: number
  /** Lo que sobra = vuelto a entregar (0 si no sobra). */
  sobraUsd: number
  /** Cuánto se pagó en efectivo: es el máximo de vuelto posible. */
  efectivoUsd: number
}

export function resumirPagos(
  pagos: Pago[],
  totalUsd: number,
  tasa: number,
  metodos: MetodoPago[],
): ResumenPagos {
  const pagadoUsd = suma(pagos, tasa)
  const efectivoUsd = suma(
    pagos.filter((p) => metodos.find((m) => m.id === p.metodo)?.daVuelto),
    tasa,
  )
  const diferencia = pagadoUsd - totalUsd
  return {
    pagadoUsd,
    faltaUsd: diferencia < -0.005 ? -diferencia : 0,
    sobraUsd: diferencia > 0.005 ? diferencia : 0,
    efectivoUsd,
  }
}

export interface VueltoCalculado {
  vuelto: ParteVuelto[]
  /** Monto de la última parte, calculado solo. */
  ultima: number
  error: string | null
}

/**
 * Vuelto mixto: el cajero escribe todas las partes menos la última y la última
 * se calcula como lo que falta, en su moneda.
 * Ej. tasa 50, sobran 2,50 $: escribe 2 $ y la última en Bs da 25,00 Bs.
 */
export function calcularVuelto(
  sobraUsd: number,
  escritas: ParteVuelto[],
  monedaUltima: Moneda,
  tasa: number,
): VueltoCalculado {
  if (escritas.some((p) => p.monto < 0))
    return { vuelto: [], ultima: 0, error: 'El vuelto no puede ser negativo.' }
  const restanteUsd = sobraUsd - suma(escritas, tasa)
  if (restanteUsd < -0.005)
    return { vuelto: [], ultima: 0, error: 'Las partes escritas pasan del vuelto que toca.' }
  const ultima = deUsd(Math.max(0, restanteUsd), monedaUltima, tasa)
  const vuelto = [...escritas, { moneda: monedaUltima, monto: ultima }]
    .filter((p) => p.monto > 0)
    .map((p) => ({ moneda: p.moneda, monto: r2(p.monto) }))
  return { vuelto, ultima, error: null }
}

/** Devuelve el motivo por el que no se puede cobrar, o null si todo cuadra. */
export function validarCobro(
  pagos: Pago[],
  vuelto: ParteVuelto[],
  totalUsd: number,
  tasa: number,
  metodos: MetodoPago[],
): string | null {
  if (!(tasa > 0)) return 'No hay tasa del día.'
  // Un premio puede dejar el total en 0: entonces no hace falta ningún pago.
  if (pagos.length === 0) return totalUsd > TOLERANCIA_USD ? 'Agrega al menos un pago.' : null
  for (const p of pagos) {
    const m = metodos.find((x) => x.id === p.metodo)
    if (!m) return 'Método de pago desconocido.'
    if (!(p.monto > 0)) return `Escribe el monto de ${m.nombre}.`
    if (m.pideReferencia && !p.referencia?.trim()) return `${m.nombre}: falta el número de referencia.`
  }
  const { pagadoUsd, faltaUsd, efectivoUsd } = resumirPagos(pagos, totalUsd, tasa, metodos)
  if (faltaUsd > TOLERANCIA_USD) return 'Todavía falta dinero.'
  const vueltoUsd = suma(vuelto, tasa)
  if (vueltoUsd > efectivoUsd + TOLERANCIA_USD)
    return 'Solo el efectivo da vuelto: el pago móvil debe ser exacto.'
  if (Math.abs(pagadoUsd - vueltoUsd - totalUsd) > TOLERANCIA_USD)
    return 'Los pagos menos el vuelto no dan el total.'
  return null
}

/** Mensaje claro para los errores de venta del contrato. */
export function mensajeErrorVenta(codigo: string, mensaje: string): string {
  switch (codigo) {
    case 'SIN_STOCK':
      return `Sin stock: ${mensaje}`
    case 'PAGO_MOVIL_REPETIDO':
      return `Esa referencia de pago móvil ya se usó en otra venta. ${mensaje}`
    case 'PAGO_NO_CUADRA':
      return 'Los pagos menos el vuelto no dan el total. Revisa los montos.'
    case 'VUELTO_INVALIDO':
      return 'El vuelto no es válido: solo el efectivo da vuelto.'
    case 'TARJETA_INVALIDA':
      return 'Ese pasaporte no existe. Revisa el código (PF-XXXX).'
    case 'RECOMPENSA_INVALIDA':
      return 'Ese código de premio no existe.'
    case 'RECOMPENSA_USADA':
      return 'Ese premio ya se canjeó.'
    case 'RECOMPENSA_NO_APLICA':
      return mensaje
    default:
      return mensaje
  }
}
